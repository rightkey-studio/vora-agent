package douyin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/chromedp/cdproto/cdp"
	"github.com/chromedp/cdproto/network"
	"github.com/chromedp/chromedp"

	"vora-agent/content-resolver/internal/browser"
)

const (
	desktopUserAgent   = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36"
	webDetailPath      = "/aweme/v1/web/aweme/detail/"
	playerPollInterval = 250 * time.Millisecond
)

// browserDomains 是网页播放路径允许解析的域名后缀；图片、统计与第三方域名不在其中。
var browserDomains = []string{
	"douyin.com", "douyinstatic.com", "douyinvod.com", "bytedance.com", "bytetos.com",
	"bytescm.com", "yhgfb-cn-static.com", "bytegoofy.com", "zijieapi.com", "bytednsdoc.com",
}

// WebDetailFetcher 通过网页播放路径取得作品的 web detail JSON。
type WebDetailFetcher interface {
	FetchWebDetail(ctx context.Context, videoID string) (string, error)
}

// BrowserRunner 是网页播放路径依赖的受限浏览器能力。
type BrowserRunner interface {
	Run(ctx context.Context, opts browser.RunOptions, fn func(context.Context) error) error
}

// BrowserWebDetailFetcher 用服务端临时浏览器加载规范作品页，等待目标播放器就绪后返回页面自身加载的作品详情。
type BrowserWebDetailFetcher struct {
	Runner BrowserRunner
	// pageOrigin 仅供包内测试替换为本地页面。
	pageOrigin string
}

// NewBrowserWebDetailFetcher 构造网页播放路径 fetcher。
func NewBrowserWebDetailFetcher(runner BrowserRunner) *BrowserWebDetailFetcher {
	return &BrowserWebDetailFetcher{Runner: runner}
}

// FetchWebDetail 返回目标作品的 web detail JSON；平台明确过滤或页面跳离目标作品时返回 ErrContentUnavailable。
func (f *BrowserWebDetailFetcher) FetchWebDetail(ctx context.Context, videoID string) (string, error) {
	videoID = strings.TrimSpace(videoID)
	if !isVideoID(videoID) {
		return "", errors.New("douyin: invalid content id")
	}
	if f == nil || f.Runner == nil {
		return "", errors.New("douyin: browser fallback unavailable")
	}
	domains := browserDomains
	if f.pageOrigin != "" {
		domains = append(append([]string(nil), browserDomains...), f.allowedPageHost())
	}
	var body string
	err := f.Runner.Run(ctx, browser.RunOptions{
		Name: "douyin.video_page", UserAgent: desktopUserAgent, AllowedDomains: domains,
	}, func(ctx context.Context) error {
		var err error
		body, err = f.loadVideoPage(ctx, videoID)
		return err
	})
	if err != nil {
		return "", err
	}
	return body, nil
}

type webDetailSignal struct {
	body           string
	filteredReason string
	filtered       bool
}

type playerState struct {
	Path     string `json:"path"`
	Ready    bool   `json:"ready"`
	Identity bool   `json:"identity"`
}

func (f *BrowserWebDetailFetcher) loadVideoPage(ctx context.Context, videoID string) (string, error) {
	signals := make(chan webDetailSignal, 8)
	var mu sync.Mutex
	pending := make(map[network.RequestID]struct{})
	target := chromedp.FromContext(ctx).Target
	chromedp.ListenTarget(ctx, func(event any) {
		switch e := event.(type) {
		case *network.EventResponseReceived:
			if e.Response != nil && isWebDetailURL(e.Response.URL, videoID, f.allowedPageHost()) {
				mu.Lock()
				pending[e.RequestID] = struct{}{}
				mu.Unlock()
			}
		case *network.EventLoadingFinished:
			mu.Lock()
			_, ok := pending[e.RequestID]
			delete(pending, e.RequestID)
			mu.Unlock()
			if !ok {
				return
			}
			// 事件回调内不能同步发 CDP 命令，读取响应体放到独立 goroutine。
			go func(requestID network.RequestID) {
				payload, err := network.GetResponseBody(requestID).Do(cdp.WithExecutor(ctx, target))
				if err != nil || len(payload) > maxPageBytes {
					return
				}
				if signal, ok := classifyWebDetail(string(payload), videoID); ok {
					select {
					case signals <- signal:
					default:
					}
				}
			}(e.RequestID)
		}
	})

	if err := chromedp.Run(ctx, chromedp.Navigate(f.videoPageURL(videoID))); err != nil {
		return "", fmt.Errorf("douyin: video page navigation failed: %w", err)
	}
	expectedPath := "/video/" + videoID
	script := playerStateScript(videoID)
	ticker := time.NewTicker(playerPollInterval)
	defer ticker.Stop()
	detail := ""
	for {
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case signal := <-signals:
			if signal.filtered {
				return "", fmt.Errorf("%w: %w", browser.ErrPageRejected, &FilteredError{Source: "web detail", Reason: signal.filteredReason})
			}
			if detail == "" {
				detail = signal.body
			}
		case <-ticker.C:
		}
		var state playerState
		if err := chromedp.Run(ctx, chromedp.Evaluate(script, &state)); err != nil {
			if ctx.Err() != nil {
				return "", ctx.Err()
			}
			continue
		}
		if state.Path != "" && state.Path != expectedPath {
			// 平台对不可见作品会把页面跳到推荐流并播放其他视频，不能把那个播放器当作目标。
			return "", fmt.Errorf("%w: %w", browser.ErrPageRejected, &FilteredError{Source: "video page", Reason: "redirected"})
		}
		if detail != "" && state.Ready && state.Identity {
			return detail, nil
		}
	}
}

func (f *BrowserWebDetailFetcher) videoPageURL(videoID string) string {
	if f.pageOrigin != "" {
		return strings.TrimRight(f.pageOrigin, "/") + "/video/" + videoID
	}
	return videoURL(videoID)
}

func (f *BrowserWebDetailFetcher) allowedPageHost() string {
	if f.pageOrigin != "" {
		if parsed, err := url.Parse(f.pageOrigin); err == nil {
			return parsed.Hostname()
		}
	}
	return "www.douyin.com"
}

func isWebDetailURL(rawURL, videoID, pageHost string) bool {
	parsed, err := url.Parse(rawURL)
	if err != nil || parsed.Path != webDetailPath {
		return false
	}
	if host := strings.ToLower(parsed.Hostname()); host != pageHost {
		return false
	}
	return parsed.Query().Get("aweme_id") == videoID
}

// classifyWebDetail 只接受作品 ID 与目标一致的详情或过滤响应。
func classifyWebDetail(body, videoID string) (webDetailSignal, bool) {
	var envelope struct {
		AwemeDetail *struct {
			ID string `json:"aweme_id"`
		} `json:"aweme_detail"`
		FilterDetail *rawFilterDetail `json:"filter_detail"`
	}
	if err := json.Unmarshal([]byte(body), &envelope); err != nil {
		return webDetailSignal{}, false
	}
	if envelope.AwemeDetail != nil && strings.TrimSpace(envelope.AwemeDetail.ID) == videoID {
		return webDetailSignal{body: body}, true
	}
	if envelope.AwemeDetail == nil && envelope.FilterDetail != nil && strings.TrimSpace(envelope.FilterDetail.AwemeID) == videoID {
		return webDetailSignal{filtered: true, filteredReason: envelope.FilterDetail.FilterReason}, true
	}
	return webDetailSignal{}, false
}

// playerStateScript 只检查目标作品容器内的 video：必须已有可播放数据，且 source 的 __vid 等于作品 ID。
func playerStateScript(videoID string) string {
	return fmt.Sprintf(`(() => {
  const id = %q;
  const root = document.querySelector('.video_' + id);
  const video = root ? root.querySelector('video') : null;
  const sources = video ? [video.currentSrc, video.src, ...Array.from(video.querySelectorAll('source')).map((s) => s.src)] : [];
  const identity = sources.some((value) => {
    try { return !!value && new URL(value).searchParams.get('__vid') === id; } catch (e) { return false; }
  });
  return { path: location.pathname, ready: !!video && video.readyState >= 2, identity };
})()`, videoID)
}
