package tiktok

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/chromedp/cdproto/network"
	"github.com/chromedp/chromedp"

	"vora-agent/content-resolver/internal/browser"
)

// browserDomains 是临时浏览器允许解析的域名后缀，其余域名一律解析失败。
var browserDomains = []string{
	"tiktok.com", "tiktokcdn.com", "tiktokcdn-us.com", "tiktokv.com", "tiktokv.us", "tiktokw.us",
	"ttwstatic.com", "byteoversea.com", "ibytedtos.com", "ibyteimg.com", "tiktokcdn-eu.com", "tiktokv.eu",
}

const browserPollInterval = 300 * time.Millisecond

// BrowserRunner 是浏览器备用路径依赖的受限浏览器能力（与 douyin 共用同一个 runner）。
type BrowserRunner interface {
	Run(ctx context.Context, opts browser.RunOptions, fn func(context.Context) error) error
}

// BrowserPageFetcher 用独立临时浏览器打开作品页，读取页面中的 SSR 数据与 Cookie。
// 浏览器每次使用全新的临时 profile，不读取个人浏览器账号。
type BrowserPageFetcher struct {
	Runner BrowserRunner
}

// NewBrowserPageFetcher 构造浏览器备用路径。
func NewBrowserPageFetcher(runner BrowserRunner) *BrowserPageFetcher {
	return &BrowserPageFetcher{Runner: runner}
}

// FetchPage 实现 PageFetcher。
func (f *BrowserPageFetcher) FetchPage(ctx context.Context, id string) (string, string, error) {
	if !idRE.MatchString(id) {
		return "", "", errors.New("tiktok: invalid content id")
	}
	if f == nil || f.Runner == nil {
		return "", "", errors.New("tiktok: browser fallback unavailable")
	}
	var payload, cookie string
	err := f.Runner.Run(ctx, browser.RunOptions{Name: "tiktok.video_page", UserAgent: desktopUserAgent, AllowedDomains: browserDomains},
		func(ctx context.Context) error {
			if err := chromedp.Run(ctx, chromedp.Navigate(videoURL("", id))); err != nil {
				return fmt.Errorf("tiktok: page navigation failed: %w", err)
			}
			const script = `(() => { const s = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__'); return s ? s.textContent : ''; })()`
			ticker := time.NewTicker(browserPollInterval)
			defer ticker.Stop()
			for {
				var text string
				if err := chromedp.Run(ctx, chromedp.Evaluate(script, &text)); err == nil && strings.Contains(text, "webapp.video-detail") {
					payload = text
					break
				}
				select {
				case <-ctx.Done():
					return ctx.Err()
				case <-ticker.C:
				}
			}
			return chromedp.Run(ctx, chromedp.ActionFunc(func(ctx context.Context) error {
				cookies, err := network.GetCookies().WithURLs([]string{"https://www.tiktok.com/"}).Do(ctx)
				if err != nil {
					return err
				}
				parts := make([]string, 0, len(cookies))
				for _, ck := range cookies {
					parts = append(parts, ck.Name+"="+ck.Value)
				}
				cookie = strings.Join(parts, "; ")
				return nil
			}))
		})
	if err != nil {
		return "", "", err
	}
	return payload, cookie, nil
}
