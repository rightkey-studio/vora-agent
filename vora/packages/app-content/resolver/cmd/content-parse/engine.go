package main

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"regexp"
	"sort"
	"strings"
	"time"

	"vora-agent/content-resolver/internal/adapter"
	"vora-agent/content-resolver/internal/adapter/bilibili"
	"vora-agent/content-resolver/internal/adapter/detect"
	"vora-agent/content-resolver/internal/adapter/douyin"
	"vora-agent/content-resolver/internal/adapter/tiktok"
	"vora-agent/content-resolver/internal/adapter/xiaohongshu"
	"vora-agent/content-resolver/internal/browser"
	safeclient "vora-agent/content-resolver/internal/client"
)

const mediaUA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"

// engine is everything that reaches the platforms: the adapters, the media client and the optional local browser.
// Tests replace the resolvers and keep the rest of the service.
type engine struct {
	resolvers        map[adapter.Platform]adapter.ContentResolver
	tiktok           *tiktok.Client
	http             *http.Client
	browserPath      string
	browserAvailable bool
	// mediaAllowed rejects file addresses outside the platforms' public hosts before they are stored.
	mediaAllowed func(string) bool
}

func newResolvers() engine {
	allowFakeIP()
	d := douyin.NewClient()
	t := tiktok.NewClient()
	path := findBrowser()
	if path != "" {
		if runner, err := browser.NewRunner(browser.Config{ExecPath: path, MaxConcurrent: 1, Timeout: 60 * time.Second}); err == nil {
			d.WebDetail = douyin.NewBrowserWebDetailFetcher(runner)
			t.Browser = tiktok.NewBrowserPageFetcher(runner)
		}
	}
	return engine{tiktok: t, browserPath: path, browserAvailable: d.WebDetail != nil, http: safeclient.NewSafeHTTPClient(10*time.Minute, false),
		mediaAllowed: func(u string) bool { return safeclient.AllowedMediaURL(u, false) },
		resolvers: map[adapter.Platform]adapter.ContentResolver{
			adapter.PlatformDouyin:      douyin.NewContentAdapter(d),
			adapter.PlatformXiaohongshu: xiaohongshu.NewContentAdapter(xiaohongshu.NewClient()),
			adapter.PlatformBilibili:    bilibili.NewContentAdapter(bilibili.NewClient()),
			tiktok.Platform:             tiktok.NewContentAdapter(t),
		}}
}

// A proxy in Fake-IP mode answers every name with 198.18.0.0/15, which the safe client otherwise refuses as private.
// The exemption is only turned on when the local resolver really does that.
func allowFakeIP() {
	if _, configured := os.LookupEnv("CONTENT_MEDIA_ALLOW_FAKE_IP"); configured {
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	ips, _ := net.DefaultResolver.LookupIP(ctx, "ip4", "v.douyin.com")
	_, fakeRange, _ := net.ParseCIDR("198.18.0.0/15")
	for _, ip := range ips {
		if fakeRange.Contains(ip) {
			_ = os.Setenv("CONTENT_MEDIA_ALLOW_FAKE_IP", "true")
			return
		}
	}
}

// Douyin pages that only render in a desktop browser, and TikTok's login window, use an installed Chrome or Edge.
func findBrowser() string {
	candidates := []string{os.Getenv("CONTENT_RESOLVER_BROWSER_PATH"),
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
		`C:\Program Files\Google\Chrome\Application\chrome.exe`, `C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`,
		`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`, `C:\Program Files\Microsoft\Edge\Application\msedge.exe`,
		"google-chrome", "chromium", "chromium-browser", "chrome.exe", "msedge.exe"}
	for _, candidate := range candidates {
		if candidate == "" {
			continue
		}
		if path, err := exec.LookPath(candidate); err == nil {
			return path
		}
	}
	return ""
}

var otherPlatformURLRE = regexp.MustCompile(`(?i)(?:https?://)?(?:[\w-]+\.)?(?:xhslink\.(?:com|cn)|xiaohongshu\.com|b23\.tv|bilibili\.com)[^\s<>'"]*`)

// extract finds every supported link in pasted text. TikTok links go first and leave the text, and other platforms'
// links are masked from the Douyin pass, because their ids are long digit runs that read as Douyin ids.
// extract finds every supported link in pasted text, in the order they were pasted.
func extract(text string) []adapter.Input {
	original := text
	inputs := make([]adapter.Input, 0)
	tiktokLinks := tiktok.ExtractInputs(text)
	if len(tiktokLinks) > 0 {
		text = tiktok.StripURLs(text)
	}
	for _, v := range douyin.ExtractInputs([]string{otherPlatformURLRE.ReplaceAllString(text, " ")}) {
		inputs = append(inputs, adapter.Input{RawInput: v, URL: douyin.NormalizeInput(v), Platform: adapter.PlatformDouyin})
	}
	for _, v := range tiktokLinks {
		inputs = append(inputs, adapter.Input{RawInput: v, URL: tiktok.NormalizeInput(v), Platform: tiktok.Platform})
	}
	other, _ := detect.Extract(text)
	inputs = append(inputs, other...)
	// Each platform is read in its own pass; a link's place in the paste decides its order. The adapters hand back the
	// matched text, the cleaned link, or (for the generic pass) the whole paste, so the link is looked up in each form.
	at := func(input adapter.Input) int {
		best := len(original)
		for _, form := range []string{input.RawInput, input.URL, strings.TrimPrefix(input.URL, "https://")} {
			if form == "" || form == original {
				continue
			}
			if i := strings.Index(original, form); i >= 0 && i < best {
				best = i
			}
		}
		return best
	}
	sort.SliceStable(inputs, func(i, j int) bool { return at(inputs[i]) < at(inputs[j]) })
	return inputs
}

func (e engine) resolve(ctx context.Context, input adapter.Input) (adapter.ResolvedContent, error) {
	resolver, ok := e.resolvers[input.Platform]
	if !ok {
		return adapter.ResolvedContent{}, errors.New("unsupported platform")
	}
	content, err := resolver.Resolve(ctx, input)
	if err != nil && input.Platform == adapter.PlatformDouyin && e.http != nil && strings.Contains(err.Error(), "router data not found") {
		// Newer /share/slides/ links redirect to the work; expand the redirect and resolve the work itself.
		if normalized, expandErr := e.expandDouyin(ctx, input.URL); expandErr == nil && normalized != input.URL {
			retry := input
			retry.URL = normalized
			content, err = resolver.Resolve(ctx, retry)
		}
	}
	return content, err
}

func (e engine) expandDouyin(ctx context.Context, rawURL string) (string, error) {
	if !safeclient.AllowedURL(rawURL, douyin.DefaultPageDomains, false) {
		return "", errors.New("unsupported share host")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", mediaUA)
	client := *e.http
	client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) >= 5 || !safeclient.AllowedURL(req.URL.String(), douyin.DefaultPageDomains, false) {
			return errors.New("unsupported redirect")
		}
		return nil
	}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("share page status %d", resp.StatusCode)
	}
	ids := douyin.ExtractInputs([]string{resp.Request.URL.Path})
	if len(ids) != 1 {
		return rawURL, nil
	}
	return douyin.NormalizeInput(ids[0]), nil
}

// tiktokHost limits the TikTok cookie to TikTok's own media hosts.
func tiktokHost(host string) bool {
	host = strings.TrimSuffix(strings.ToLower(host), ".")
	return host == "tiktok.com" || strings.HasSuffix(host, ".tiktok.com")
}

// openMedia requests one media file from the platform, forwarding a byte range when the viewer seeks.
func (e engine) openMedia(ctx context.Context, a asset, byteRange string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, a.URL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", mediaUA)
	req.Header.Set("Referer", a.Referer)
	req.Header.Set("Accept", "*/*")
	if a.Cookie != "" && tiktokHost(req.URL.Hostname()) {
		req.Header.Set("Cookie", a.Cookie)
	}
	if byteRange != "" {
		req.Header.Set("Range", byteRange)
	}
	resp, err := e.http.Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusPartialContent {
		resp.Body.Close()
		return nil, &mediaStatusError{status: resp.StatusCode}
	}
	ct := strings.ToLower(resp.Header.Get("Content-Type"))
	if !strings.HasPrefix(ct, "video/") && !strings.HasPrefix(ct, "image/") && !strings.HasPrefix(ct, "audio/") && !strings.HasPrefix(ct, "application/octet-stream") {
		resp.Body.Close()
		return nil, errNotMedia
	}
	return resp, nil
}

type mediaStatusError struct{ status int }

func (e *mediaStatusError) Error() string { return fmt.Sprintf("media status %d", e.status) }

var errNotMedia = errors.New("media source returned no media")
