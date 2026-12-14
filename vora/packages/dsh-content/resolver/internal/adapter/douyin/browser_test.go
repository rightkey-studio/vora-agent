package douyin

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"vora-agent/content-resolver/internal/browser"
)

const browserFixtureID = "7644309871765242098"

func webDetailFixture(id, mediaToken string) string {
	return fmt.Sprintf(`{
		"status_code": 0,
		"aweme_detail": {
			"aweme_id": %q,
			"desc": "学会找切入点 #标志设计",
			"create_time": 1779851100,
			"author": {"uid": "100", "sec_uid": "MS4w-fixture", "nickname": "设计师"},
			"statistics": {"digg_count": 10, "comment_count": 2, "share_count": 3, "collect_count": 4},
			"video": {
				"duration": 48135, "width": 1440, "height": 1920,
				"play_addr": {"url_list": ["https://v26-web.douyinvod.example/%s/play.mp4"], "width": 1080, "height": 1440, "data_size": 3276591},
				"bit_rate": [{
					"gear_name": "adapt_lowest_1440_1", "bit_rate": 278979, "is_h265": 1,
					"play_addr": {"url_list": ["https://v26-web.douyinvod.example/%s/h265.mp4"], "width": 1440, "height": 1920, "data_size": 1678582}
				}]
			}
		},
		"status_code": 0
	}`, id, mediaToken, mediaToken)
}

const filteredDetailFixture = `{"aweme_detail":null,"filter_detail":{"aweme_id":"` + browserFixtureID + `","filter_reason":"base_charge_limit_source"},"status_code":0}`

type fakeWebDetail struct {
	body  string
	err   error
	calls int
	ids   []string
}

func (f *fakeWebDetail) FetchWebDetail(_ context.Context, videoID string) (string, error) {
	f.calls++
	f.ids = append(f.ids, videoID)
	return f.body, f.err
}

// restrictedPlatformClient 模拟目标样本：分享页无作品数据、app detail 返回过滤原因，媒体 CDN 可探测。
func restrictedPlatformClient(t *testing.T, appDetail string) (*Client, *int) {
	t.Helper()
	const finalURL = "https://www.iesdouyin.com/share/video/" + browserFixtureID + "/"
	appCalls := 0
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		switch req.URL.Hostname() {
		case "v.douyin.com":
			return &http.Response{StatusCode: http.StatusFound, Header: http.Header{"Location": {finalURL}}, Body: io.NopCloser(strings.NewReader("")), Request: req}, nil
		case "www.iesdouyin.com", "www.douyin.com":
			body := `<html><script>window._ROUTER_DATA = {"loaderData":{"video_(id)/page":{"videoInfoRes":{"item_list":[]}}}}</script></html>`
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader(body)), Request: req}, nil
		case "aweme.snssdk.com":
			appCalls++
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader(appDetail)), Request: req}, nil
		case "v26-web.douyinvod.example":
			if req.Header.Get("Referer") != "https://www.douyin.com/video/"+browserFixtureID {
				t.Fatalf("media referer = %q", req.Header.Get("Referer"))
			}
			return &http.Response{
				StatusCode: http.StatusPartialContent,
				Header:     http.Header{"Content-Type": {"video/mp4"}, "Content-Range": {"bytes 0-0/1678582"}},
				Body:       io.NopCloser(strings.NewReader("x")),
			}, nil
		default:
			t.Fatalf("unexpected request host = %q", req.URL.Hostname())
			return nil, nil
		}
	})}
	return client, &appCalls
}

func TestResolveContentUsesBrowserFallbackWhenDetailIsFiltered(t *testing.T) {
	client, appCalls := restrictedPlatformClient(t, filteredDetailFixture)
	web := &fakeWebDetail{body: webDetailFixture(browserFixtureID, "sig-a")}
	client.WebDetail = web

	content, err := client.ResolveContent(context.Background(), "https://v.douyin.com/XE3jN9ey2yo/")
	if err != nil {
		t.Fatalf("ResolveContent() error = %v", err)
	}
	if web.calls != 1 || web.ids[0] != browserFixtureID {
		t.Fatalf("browser fallback calls = %d ids = %v", web.calls, web.ids)
	}
	if *appCalls != 1 {
		t.Fatalf("app detail calls = %d, want 1", *appCalls)
	}
	if content.PlatformContentID != browserFixtureID || content.CanonicalURL != "https://www.douyin.com/video/"+browserFixtureID {
		t.Fatalf("content identity = %q %q", content.PlatformContentID, content.CanonicalURL)
	}
	if content.Title == "" || content.Author == nil || content.Author.Nickname != "设计师" || content.PublishedAt != 1779851100 {
		t.Fatalf("content metadata = %#v", content)
	}
	if len(content.Media) != 1 || content.Media[0].DurationMS != 48135 || content.Media[0].Width != 1440 || content.Media[0].Height != 1920 {
		t.Fatalf("media = %#v", content.Media)
	}
	variants := content.Media[0].URLVariants
	if len(variants) != 2 {
		t.Fatalf("variants = %#v", variants)
	}
	found1440 := false
	for _, variant := range variants {
		if variant.Width == 1440 && variant.Height == 1920 && variant.Codec == "h265" && variant.FileSizeBytes == 1678582 {
			found1440 = true
		}
	}
	if !found1440 {
		t.Fatalf("1440x1920 h265 variant missing: %#v", variants)
	}
}

func TestBrowserFallbackKeepsMediaIdentityAcrossRefresh(t *testing.T) {
	client, _ := restrictedPlatformClient(t, filteredDetailFixture)
	client.WebDetail = &fakeWebDetail{body: webDetailFixture(browserFixtureID, "sig-first")}
	first, err := client.ResolveContent(context.Background(), "https://www.douyin.com/video/"+browserFixtureID)
	if err != nil {
		t.Fatalf("first ResolveContent() error = %v", err)
	}
	// 刷新流程以存量 RefreshURL 重新解析；临时签名变化后媒体与变体身份必须不变。
	client.WebDetail = &fakeWebDetail{body: webDetailFixture(browserFixtureID, "sig-refreshed")}
	second, err := client.ResolveContent(context.Background(), "https://www.douyin.com/video/"+browserFixtureID)
	if err != nil {
		t.Fatalf("refresh ResolveContent() error = %v", err)
	}
	if first.Media[0].MediaID != second.Media[0].MediaID {
		t.Fatalf("media id changed: %q -> %q", first.Media[0].MediaID, second.Media[0].MediaID)
	}
	firstIDs := map[string]bool{}
	for _, variant := range first.Media[0].URLVariants {
		firstIDs[variant.VariantID] = true
	}
	for _, variant := range second.Media[0].URLVariants {
		if !firstIDs[variant.VariantID] {
			t.Fatalf("variant id %q not stable across refresh", variant.VariantID)
		}
		if !strings.Contains(variant.URL, "sig-refreshed") {
			t.Fatalf("refresh did not use the new temporary URL: %q", variant.URL)
		}
	}
}

func TestBrowserFallbackRestrictedIsContentUnavailable(t *testing.T) {
	client, _ := restrictedPlatformClient(t, filteredDetailFixture)
	client.WebDetail = &fakeWebDetail{err: fmt.Errorf("%w: %w", browser.ErrPageRejected, &FilteredError{Source: "web detail", Reason: "core_dep"})}

	_, err := client.ResolveContent(context.Background(), browserFixtureID)
	if !errors.Is(err, ErrContentUnavailable) {
		t.Fatalf("ResolveContent() error = %v, want ErrContentUnavailable", err)
	}
	if !strings.Contains(err.Error(), "web detail filtered (core_dep)") {
		t.Fatalf("error should carry safe filter reason for logs: %v", err)
	}
}

func TestBrowserFallbackTimeoutIsNotReportedAsRestricted(t *testing.T) {
	client, _ := restrictedPlatformClient(t, filteredDetailFixture)
	client.WebDetail = &fakeWebDetail{err: browser.ErrTimeout}

	_, err := client.ResolveContent(context.Background(), browserFixtureID)
	if err == nil || !errors.Is(err, browser.ErrTimeout) {
		t.Fatalf("ResolveContent() error = %v, want browser timeout", err)
	}
	if errors.Is(err, ErrContentUnavailable) {
		t.Fatalf("timeout must not be classified as restricted content: %v", err)
	}
	if !strings.Contains(err.Error(), "app detail filtered (base_charge_limit_source)") {
		t.Fatalf("app detail filter reason should stay in the log error: %v", err)
	}
}

func TestFilteredAppDetailWithoutBrowserIsContentUnavailable(t *testing.T) {
	client, _ := restrictedPlatformClient(t, filteredDetailFixture)

	_, err := client.ResolveContent(context.Background(), browserFixtureID)
	if !errors.Is(err, ErrContentUnavailable) {
		t.Fatalf("ResolveContent() error = %v, want ErrContentUnavailable", err)
	}
}

func TestOriginalPathDoesNotStartBrowser(t *testing.T) {
	page := readFixture(t, "video.html")
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		switch req.URL.Hostname() {
		case "www.douyin.com":
			return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader(page)), Request: req}, nil
		case "media.example.test":
			return &http.Response{
				StatusCode: http.StatusPartialContent,
				Header:     http.Header{"Content-Type": {"video/mp4"}, "Content-Range": {"bytes 0-0/4096"}},
				Body:       io.NopCloser(strings.NewReader("x")),
			}, nil
		default:
			t.Fatalf("unexpected request host = %q", req.URL.Hostname())
			return nil, nil
		}
	})}
	web := &fakeWebDetail{err: errors.New("browser must not be used")}
	client.WebDetail = web
	if _, err := client.ResolveContent(context.Background(), "https://www.douyin.com/video/7000000000000000001"); err != nil {
		t.Fatalf("ResolveContent() error = %v", err)
	}
	if web.calls != 0 {
		t.Fatalf("browser fallback calls = %d, want 0", web.calls)
	}
}

func TestAppDetailSuccessDoesNotStartBrowser(t *testing.T) {
	client, appCalls := restrictedPlatformClient(t, webDetailFixture(browserFixtureID, "sig-app"))
	web := &fakeWebDetail{err: errors.New("browser must not be used")}
	client.WebDetail = web
	if _, err := client.ResolveContent(context.Background(), browserFixtureID); err != nil {
		t.Fatalf("ResolveContent() error = %v", err)
	}
	if *appCalls == 0 || web.calls != 0 {
		t.Fatalf("app calls = %d browser calls = %d", *appCalls, web.calls)
	}
}

func TestExtractWebDetailItemRejectsOtherWorks(t *testing.T) {
	if _, err := ExtractWebDetailItem(webDetailFixture("7000000000000000009", "sig"), browserFixtureID); err == nil {
		t.Fatal("ExtractWebDetailItem() accepted a different work")
	}
	if _, err := ExtractWebDetailItem(filteredDetailFixture, browserFixtureID); !errors.Is(err, ErrContentUnavailable) {
		t.Fatalf("filtered web detail error = %v", err)
	}
	if _, ok := classifyWebDetail(`{"aweme_detail":null,"filter_detail":{"aweme_id":"7000000000000000009","filter_reason":"x"}}`, browserFixtureID); ok {
		t.Fatal("classifyWebDetail() accepted another work's filter response")
	}
}

func TestFilteredErrorDropsUnsafeReason(t *testing.T) {
	err := &FilteredError{Source: "app detail", Reason: "https://evil.example/?token=secret"}
	if strings.Contains(err.Error(), "secret") || !strings.Contains(err.Error(), "(unknown)") {
		t.Fatalf("FilteredError.Error() = %q", err.Error())
	}
}

func TestBrowserFallbackRejectsImageNotes(t *testing.T) {
	client, _ := restrictedPlatformClient(t, filteredDetailFixture)
	client.WebDetail = &fakeWebDetail{body: `{"status_code":0,"aweme_detail":{"aweme_id":"` + browserFixtureID + `","images":[{"url_list":["https://p3.example/img.jpg"]}]}}`}
	if _, err := client.ResolveContent(context.Background(), browserFixtureID); err == nil || !strings.Contains(err.Error(), "video only") {
		t.Fatalf("ResolveContent() error = %v", err)
	}
}

// 以下用例启动真实 headless 浏览器访问本地模拟作品页，需设置 CONTENT_RESOLVER_BROWSER_PATH。

func realBrowserFetcher(t *testing.T, timeout time.Duration, page string) *BrowserWebDetailFetcher {
	t.Helper()
	execPath := os.Getenv("CONTENT_RESOLVER_BROWSER_PATH")
	if execPath == "" {
		t.Skip("CONTENT_RESOLVER_BROWSER_PATH not set")
	}
	runner, err := browser.NewRunner(browser.Config{ExecPath: execPath, MaxConcurrent: 1, Timeout: timeout, AllowPrivateNetworks: true})
	if err != nil {
		t.Fatalf("NewRunner() error = %v", err)
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/video/"+browserFixtureID:
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			_, _ = io.WriteString(w, page)
		case r.URL.Path == webDetailPath && r.URL.Query().Get("aweme_id") == browserFixtureID:
			w.Header().Set("Content-Type", "application/json")
			if r.URL.Query().Get("mode") == "filtered" {
				_, _ = io.WriteString(w, filteredDetailFixture)
				return
			}
			_, _ = io.WriteString(w, webDetailFixture(browserFixtureID, "sig-page"))
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(server.Close)
	return &BrowserWebDetailFetcher{Runner: runner, pageOrigin: server.URL}
}

// fakePlayerPage 模拟作品页：拉取 web detail 后渲染目标容器；readyState 由测试页声明，避免依赖真实解码。
func fakePlayerPage(detailQuery, playerID string, ready bool, redirect bool) string {
	return fmt.Sprintf(`<!doctype html><html><body><div id="root"></div><script>
fetch('%s?aweme_id=%s%s').then((r) => r.json()).then(() => {
  if (%t) { history.replaceState(null, '', '/jingxuan?modal_id=7000000000000000009'); }
  const root = document.createElement('div');
  root.className = 'video-detail-container video_%s';
  const video = document.createElement('video');
  const source = document.createElement('source');
  source.src = location.origin + '/media.mp4?__vid=%s';
  video.appendChild(source);
  Object.defineProperty(video, 'readyState', { get: () => (%t ? 4 : 0) });
  root.appendChild(video);
  document.getElementById('root').appendChild(root);
});
</script></body></html>`, webDetailPath, browserFixtureID, detailQuery, redirect, playerID, playerID, ready)
}

func TestBrowserWebDetailFetcherReturnsTargetDetail(t *testing.T) {
	fetcher := realBrowserFetcher(t, 20*time.Second, fakePlayerPage("", browserFixtureID, true, false))
	body, err := fetcher.FetchWebDetail(context.Background(), browserFixtureID)
	if err != nil {
		t.Fatalf("FetchWebDetail() error = %v", err)
	}
	item, err := ExtractWebDetailItem(body, browserFixtureID)
	if err != nil || item.ID != browserFixtureID || item.DurationMS != 48135 {
		t.Fatalf("item = %#v err = %v", item, err)
	}
}

func TestBrowserWebDetailFetcherRejectsFilteredDetail(t *testing.T) {
	fetcher := realBrowserFetcher(t, 20*time.Second, fakePlayerPage("&mode=filtered", browserFixtureID, false, false))
	_, err := fetcher.FetchWebDetail(context.Background(), browserFixtureID)
	if !errors.Is(err, ErrContentUnavailable) || !errors.Is(err, browser.ErrPageRejected) {
		t.Fatalf("FetchWebDetail() error = %v, want restricted", err)
	}
}

func TestBrowserWebDetailFetcherRejectsRedirectToOtherWork(t *testing.T) {
	fetcher := realBrowserFetcher(t, 20*time.Second, fakePlayerPage("", browserFixtureID, true, true))
	_, err := fetcher.FetchWebDetail(context.Background(), browserFixtureID)
	if !errors.Is(err, ErrContentUnavailable) {
		t.Fatalf("FetchWebDetail() error = %v, want restricted redirect", err)
	}
}

func TestBrowserWebDetailFetcherIgnoresOtherPlayerAndTimesOut(t *testing.T) {
	fetcher := realBrowserFetcher(t, 4*time.Second, fakePlayerPage("", "7000000000000000009", true, false))
	started := time.Now()
	_, err := fetcher.FetchWebDetail(context.Background(), browserFixtureID)
	if !errors.Is(err, browser.ErrTimeout) {
		t.Fatalf("FetchWebDetail() error = %v, want timeout", err)
	}
	if elapsed := time.Since(started); elapsed > 10*time.Second {
		t.Fatalf("timeout took %s", elapsed)
	}
}

func TestBrowserWebDetailFetcherHonorsCancel(t *testing.T) {
	fetcher := realBrowserFetcher(t, 20*time.Second, fakePlayerPage("", browserFixtureID, false, false))
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	_, err := fetcher.FetchWebDetail(ctx, browserFixtureID)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("FetchWebDetail() error = %v, want caller deadline", err)
	}
}
