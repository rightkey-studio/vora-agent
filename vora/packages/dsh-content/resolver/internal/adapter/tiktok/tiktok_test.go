package tiktok

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"strings"
	"sync"
	"testing"

	"vora-agent/content-resolver/internal/adapter"
	safeclient "vora-agent/content-resolver/internal/client"
)

func TestExtractInputs(t *testing.T) {
	text := `看看这个 https://www.tiktok.com/@tiktok/video/7106594312292453675?is_from_webapp=1&sender_device=pc，
再来一个短链 vm.tiktok.com/ZMabc123/ 和重复的 https://m.tiktok.com/v/7106594312292453675.html
抖音的不算 https://v.douyin.com/qYE4pZ0ngjk/ 以及 https://example.com/tiktok.com`
	got := ExtractInputs(text)
	want := []string{
		"https://www.tiktok.com/@tiktok/video/7106594312292453675?is_from_webapp=1&sender_device=pc",
		"https://vm.tiktok.com/ZMabc123/",
	}
	if strings.Join(got, "|") != strings.Join(want, "|") {
		t.Fatalf("ExtractInputs = %q, want %q", got, want)
	}
	if stripped := StripURLs(text); strings.Contains(stripped, "7106594312292453675") || !strings.Contains(stripped, "v.douyin.com") {
		t.Fatalf("StripURLs = %q", stripped)
	}
}

func TestNormalizeInput(t *testing.T) {
	cases := map[string]string{
		"https://www.tiktok.com/@tiktok/video/7106594312292453675?lang=en": "https://www.tiktok.com/@tiktok/video/7106594312292453675",
		"https://www.tiktok.com/@some.one/photo/7300000000000000001":       "https://www.tiktok.com/@some.one/video/7300000000000000001",
		"https://m.tiktok.com/v/7106594312292453675.html":                  "https://www.tiktok.com/@/video/7106594312292453675",
		"https://www.tiktok.com/embed/v2/7106594312292453675":              "https://www.tiktok.com/embed/v2/7106594312292453675",
		"https://vt.tiktok.com/ZSabc/":                                     "https://vt.tiktok.com/ZSabc/",
		"7106594312292453675":                                              "https://www.tiktok.com/@/video/7106594312292453675",
		"https://www.tiktok.com/t/x?share_item_id=7106594312292453675":     "https://www.tiktok.com/@/video/7106594312292453675",
	}
	for in, want := range cases {
		if got := NormalizeInput(in); got != want {
			t.Errorf("NormalizeInput(%q) = %q, want %q", in, got, want)
		}
	}
}

func readFixture(t *testing.T, name string) string {
	t.Helper()
	b, err := os.ReadFile("testdata/" + name)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func TestExtractVideoItem(t *testing.T) {
	item, err := ExtractItem(readFixture(t, "video.html"), "7106594312292453675")
	if err != nil {
		t.Fatal(err)
	}
	if item.AuthorUniqueID != "tiktok" || item.AuthorNickname != "TikTok" || item.DurationMS != 24000 || len(item.Images) != 0 {
		t.Fatalf("unexpected item: %+v", item)
	}
	if item.Metrics == nil || item.Metrics.CollectCount == nil || *item.Metrics.CollectCount != 59247 || item.Metrics.PlayCount == nil {
		t.Fatalf("metrics not parsed: %+v", item.Metrics)
	}
	if len(item.Videos) < 3 {
		t.Fatalf("too few candidates: %d", len(item.Videos))
	}
	if first := item.Videos[0]; first.Height != 1920 || first.Watermarked {
		t.Fatalf("first candidate should be the highest resolution: %+v", first)
	}
	playMerged := false
	for _, c := range item.Videos {
		if c.FormatID == "play" {
			t.Fatalf("play address duplicates a gear and should be merged: %+v", c)
		}
		if strings.Contains(c.Mirrors[0], "290d9614206e4076b11579a437577a48") {
			playMerged = true
		}
	}
	if !playMerged {
		t.Fatal("web play address should be the first mirror of its gear")
	}
	last := item.Videos[len(item.Videos)-1]
	if last.FormatID != "download" || !last.Watermarked {
		t.Fatalf("last candidate should be the watermarked download: %+v", last)
	}
	for i := 1; i < len(item.Videos)-1; i++ {
		prev, cur := item.Videos[i-1], item.Videos[i]
		if cur.Watermarked {
			t.Fatalf("gear marked watermarked: %+v", cur)
		}
		if shortSide(cur) > shortSide(prev) || (shortSide(cur) == shortSide(prev) && cur.Codec == "h264" && prev.Codec == "h265") {
			t.Fatalf("candidates not sorted at %d: %+v", i, item.Videos)
		}
	}
	if _, err := ExtractItem(readFixture(t, "video.html"), "1111111111111111111"); err == nil {
		t.Fatal("identity mismatch not detected")
	}
}

func TestExtractPhotoItem(t *testing.T) {
	item, err := ExtractItemFromJSON(readFixture(t, "photo.json"), "")
	if err != nil {
		t.Fatal(err)
	}
	if len(item.Images) != 2 || len(item.Videos) != 0 || item.Images[1].Height != 1920 || len(item.Images[0].Mirrors) != 2 {
		t.Fatalf("unexpected images: %+v", item)
	}
	if strings.Join(item.Topics, ",") != "travel" || strings.Join(item.Mentions, ",") != "friend" {
		t.Fatalf("topics/mentions = %v %v", item.Topics, item.Mentions)
	}
	if CanonicalURL(item) != "https://www.tiktok.com/@someone/photo/7300000000000000001" {
		t.Fatalf("canonical = %s", CanonicalURL(item))
	}
}

func TestExtractErrors(t *testing.T) {
	_, err := ExtractItemFromJSON(readFixture(t, "private.json"), "")
	var unavailable *UnavailableError
	if !errors.As(err, &unavailable) || unavailable.StatusCode != 10204 || !errors.Is(err, ErrContentUnavailable) {
		t.Fatalf("private err = %v", err)
	}
	if _, err := ExtractItem("<html>captcha</html>", ""); !errors.Is(err, ErrDataNotFound) {
		t.Fatalf("missing data err = %v", err)
	}
}

// fakeProbe 模拟 TikTok CDN：tiktok.com 下的视频地址没有 tt_chain_token 时返回 403。
func fakeProbe(t *testing.T) func(ctx context.Context, u, cookie string, image bool) (safeclient.MediaProbe, error) {
	return func(_ context.Context, u, cookie string, image bool) (safeclient.MediaProbe, error) {
		if strings.Contains(u, "/aweme/v1/play/") {
			return safeclient.MediaProbe{}, errors.New("mirror down")
		}
		if image {
			return safeclient.MediaProbe{ContentType: "image/jpeg", FileSizeBytes: 1000}, nil
		}
		if !strings.Contains(cookie, "tt_chain_token=abc") {
			return safeclient.MediaProbe{}, errors.New("media status 403")
		}
		return safeclient.MediaProbe{ContentType: "video/mp4", FileSizeBytes: 12345}, nil
	}
}

func testServer(t *testing.T) (*httptest.Server, *sync.Map) {
	page := readFixture(t, "video.html")
	hits := &sync.Map{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Store(r.URL.Path, true)
		switch {
		case r.URL.Path == "/ZMshort/":
			http.Redirect(w, r, "https://www.tiktok.com/@tiktok/photo/7106594312292453675?_r=1", http.StatusFound)
		case strings.HasSuffix(r.URL.Path, "/photo/7106594312292453675"):
			http.SetCookie(w, &http.Cookie{Name: "tt_chain_token", Value: "abc", Path: "/"})
			_, _ = w.Write([]byte("<html>no ssr here</html>"))
		case strings.HasSuffix(r.URL.Path, "/video/7106594312292453675"):
			http.SetCookie(w, &http.Cookie{Name: "tt_chain_token", Value: "abc", Path: "/"})
			_, _ = w.Write([]byte(page))
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	return srv, hits
}

// routeTo 把对 *.tiktok.com 的真实地址请求转发到本地测试服务，保留原始 Host 以便 Cookie jar 按真实域名工作。
type routeTo struct{ target *url.URL }

func (r routeTo) RoundTrip(req *http.Request) (*http.Response, error) {
	out := req.Clone(req.Context())
	out.URL.Scheme, out.URL.Host = r.target.Scheme, r.target.Host
	out.Host = req.URL.Host
	resp, err := http.DefaultTransport.RoundTrip(out)
	if resp != nil {
		resp.Request = req
	}
	return resp, err
}

func testClient(srv *httptest.Server, t *testing.T) *Client {
	target, _ := url.Parse(srv.URL)
	return &Client{HTTPClient: &http.Client{Transport: routeTo{target}}, probe: fakeProbe(t)}
}

func TestResolveContentVideo(t *testing.T) {
	srv, _ := testServer(t)
	c := testClient(srv, t)
	content, err := NewContentAdapter(c).Resolve(context.Background(), adapter.Input{URL: "https://www.tiktok.com/@tiktok/video/7106594312292453675"})
	if err != nil {
		t.Fatal(err)
	}
	if content.Platform != Platform || content.ContentKind != adapter.ContentKindVideo || content.Author == nil || content.Author.Nickname != "TikTok" {
		t.Fatalf("unexpected content: %+v", content)
	}
	if len(content.Media) != 2 || content.Media[0].Role != adapter.MediaRoleCover || content.Media[1].Role != adapter.MediaRolePrimary {
		t.Fatalf("expected cover + video, got %+v", content.Media)
	}
	video := content.Media[1]
	if !video.URLVariants[0].IsPrimary || *video.URLVariants[0].Watermarked || video.URLVariants[0].Height != 1920 {
		t.Fatalf("primary variant should be watermark-free 1080p: %+v", video.URLVariants[0])
	}
	names := map[string]bool{}
	for _, v := range video.URLVariants {
		if names[v.Filename] {
			t.Fatalf("duplicate filename %s", v.Filename)
		}
		names[v.Filename] = true
	}
	for _, v := range video.URLVariants {
		if strings.Contains(v.URL, "/aweme/v1/play/") {
			t.Fatalf("failed mirror kept: %s", v.URL)
		}
		if got := c.MediaCookie(v.URL); !strings.Contains(got, "tt_chain_token=abc") {
			t.Fatalf("cookie for %s = %q", v.URL, got)
		}
	}
	if content.Metrics == nil || content.Metrics.ViewCount == nil {
		t.Fatalf("metrics missing: %+v", content.Metrics)
	}
	if c.MediaCookie("https://evil.example/x.mp4") != "" {
		t.Fatal("cookie must not be returned for non-TikTok hosts")
	}
}

func TestResolveShortLinkFallsBackToVideoPage(t *testing.T) {
	srv, hits := testServer(t)
	c := testClient(srv, t)
	content, err := c.ResolveContent(context.Background(), "https://vm.tiktok.com/ZMshort/")
	if err != nil {
		t.Fatal(err)
	}
	if content.PlatformContentID != "7106594312292453675" {
		t.Fatalf("id = %s", content.PlatformContentID)
	}
	if _, ok := hits.Load("/@/video/7106594312292453675"); !ok {
		t.Fatal("canonical video page not requested")
	}
}

func TestResolveWithoutCookieFails(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(readFixture(t, "video.html")))
	}))
	defer srv.Close()
	c := testClient(srv, t)
	if _, err := c.ResolveContent(context.Background(), "https://www.tiktok.com/@tiktok/video/7106594312292453675"); err == nil {
		t.Fatal("expected failure when the page sets no media cookie")
	}
}

type stubBrowser struct {
	payload, cookie string
	calls           int
}

func (s *stubBrowser) FetchPage(context.Context, string) (string, string, error) {
	s.calls++
	return s.payload, s.cookie, nil
}

func TestBrowserFallbackOnlyWhenDataMissing(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "7300000000000000001") {
			_, _ = w.Write([]byte(`<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">` + readFixture(t, "private.json") + `</script>`))
			return
		}
		_, _ = w.Write([]byte("<html>verify you are human</html>"))
	}))
	defer srv.Close()
	page := readFixture(t, "video.html")
	payload := page[strings.Index(page, `">`)+2 : strings.LastIndex(page, "</script>")]
	b := &stubBrowser{payload: payload, cookie: "tt_chain_token=abc"}
	c := testClient(srv, t)
	c.Browser = b
	if _, err := c.ResolveContent(context.Background(), "https://www.tiktok.com/@tiktok/video/7106594312292453675"); err != nil {
		t.Fatal(err)
	}
	if b.calls != 1 {
		t.Fatalf("browser calls = %d", b.calls)
	}
	// 平台明确返回不可见时不启动浏览器。
	if _, err := c.ResolveContent(context.Background(), "https://www.tiktok.com/@x/video/7300000000000000001"); !errors.Is(err, ErrContentUnavailable) {
		t.Fatalf("err = %v", err)
	}
	if b.calls != 1 {
		t.Fatalf("browser should not run for unavailable content, calls = %d", b.calls)
	}
}

func TestAgeRestrictedContent(t *testing.T) {
	_, err := ExtractItemFromJSON(readFixture(t, "age_restricted.json"), "7687752792127098143")
	if !errors.Is(err, ErrAgeRestricted) || !errors.Is(err, ErrContentUnavailable) {
		t.Fatalf("err = %v", err)
	}
	// 年龄限制的作品不应启动浏览器：临时浏览器同样未登录，拿不到视频。
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">` + readFixture(t, "age_restricted.json") + `</script>`))
	}))
	defer srv.Close()
	b := &stubBrowser{}
	c := testClient(srv, t)
	c.Browser = b
	if _, err := c.ResolveContent(context.Background(), "https://www.tiktok.com/@ale64478/video/7687752792127098143"); !errors.Is(err, ErrAgeRestricted) || b.calls != 0 {
		t.Fatalf("err = %v, browser calls = %d", err, b.calls)
	}
}

func TestEmptyVideoWithoutClassificationTriesBrowser(t *testing.T) {
	payload := `{"__DEFAULT_SCOPE__":{"webapp.video-detail":{"statusCode":0,"itemInfo":{"itemStruct":{"id":"7106594312292453675","video":{}}}}}}`
	if _, err := ExtractItemFromJSON(payload, ""); !errors.Is(err, ErrDataNotFound) {
		t.Fatalf("err = %v", err)
	}
}

func TestNormalizeLoginCookie(t *testing.T) {
	cases := map[string]string{
		"Cookie: sessionid=abc; tt_chain_token=x\n": "sessionid=abc; tt_chain_token=x",
		"# 注释\nsessionid=abc;\nsid_tt=def":          "sessionid=abc; sid_tt=def",
		"  abc123  ":                                "sessionid=abc123",
		"":                                          "",
	}
	for in, want := range cases {
		if got := NormalizeLoginCookie(in); got != want {
			t.Errorf("NormalizeLoginCookie(%q) = %q, want %q", in, got, want)
		}
	}
}

// ageServer 模拟 TikTok：没有 sessionid=good 时返回年龄限制的空作品，带上后返回完整作品。
func ageServer(t *testing.T) *httptest.Server {
	full := readFixture(t, "video.html")
	full = strings.ReplaceAll(full, "7106594312292453675", "7687752792127098143")
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.SetCookie(w, &http.Cookie{Name: "tt_chain_token", Value: "abc", Path: "/"})
		if ck, err := r.Cookie("sessionid"); err == nil && ck.Value == "good" {
			_, _ = w.Write([]byte(full))
			return
		}
		_, _ = w.Write([]byte(`<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">` + readFixture(t, "age_restricted.json") + `</script>`))
	}))
	t.Cleanup(srv.Close)
	return srv
}

func TestAgeRestrictedWithLoginCookie(t *testing.T) {
	c := testClient(ageServer(t), t)
	c.LoginCookie = func() string { return "Cookie: sessionid=good; sid_tt=secret" }
	content, err := c.ResolveContent(context.Background(), "https://www.tiktok.com/@ale64478/video/7687752792127098143?is_from_webapp=1")
	if err != nil {
		t.Fatal(err)
	}
	if len(content.Media) == 0 {
		t.Fatal("no media")
	}
	for _, m := range content.Media {
		for _, v := range m.URLVariants {
			got := c.MediaCookie(v.URL)
			if strings.Contains(got, "sessionid") || strings.Contains(got, "sid_tt") || strings.Contains(got, "secret") {
				t.Fatalf("login cookie leaked into media cookie: %q", got)
			}
		}
	}
}

func TestAgeRestrictedWithBadLoginCookie(t *testing.T) {
	c := testClient(ageServer(t), t)
	c.LoginCookie = func() string { return "sessionid=expired" }
	if _, err := c.ResolveContent(context.Background(), "https://www.tiktok.com/@ale64478/video/7687752792127098143"); !errors.Is(err, ErrLoginCookieRejected) {
		t.Fatalf("err = %v", err)
	}
	c.LoginCookie = func() string { return "" }
	if _, err := c.ResolveContent(context.Background(), "https://www.tiktok.com/@ale64478/video/7687752792127098143"); !errors.Is(err, ErrAgeRestricted) {
		t.Fatalf("err = %v", err)
	}
}

func TestLoginCookieNotUsedForNormalVideos(t *testing.T) {
	srv, _ := testServer(t)
	c := testClient(srv, t)
	called := false
	c.LoginCookie = func() string { called = true; return "sessionid=good" }
	if _, err := c.ResolveContent(context.Background(), "https://www.tiktok.com/@tiktok/video/7106594312292453675"); err != nil {
		t.Fatal(err)
	}
	if called {
		t.Fatal("login cookie must only be read for age-restricted posts")
	}
}
