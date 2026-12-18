package tiktok

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"vora-agent/content-resolver/internal/adapter"
	safeclient "vora-agent/content-resolver/internal/client"
)

const (
	desktopUserAgent = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36"
	maxPageBytes     = 8 << 20
	referer          = "https://www.tiktok.com/"
	// cookieTTL 与 TikTok 媒体地址的有效期同量级；过期后需要重新解析。
	cookieTTL = 72 * time.Hour
)

// PageFetcher 是页面 SSR 数据缺失时的浏览器备用路径，返回 SSR JSON 与 Cookie 头。
type PageFetcher interface {
	FetchPage(ctx context.Context, id string) (payload string, cookie string, err error)
}

// Client 负责 TikTok 页面请求、媒体探测与媒体 Cookie 管理。
type Client struct {
	HTTPClient           *http.Client
	AllowPrivateNetworks bool
	// Browser 为 nil 时只使用直接页面请求。
	Browser PageFetcher
	// LoginCookie 可选，返回用户自己提供的 TikTok 登录 Cookie。
	// 只在作品被年龄限制时使用；每次调用时读取，用户更新 Cookie 后无需重启。
	LoginCookie func() string

	// probe 仅供测试替换。
	probe func(ctx context.Context, mediaURL, cookie string, image bool) (safeclient.MediaProbe, error)

	cookies sync.Map // media URL -> cookieEntry
}

type cookieEntry struct {
	header  string
	expires time.Time
}

// NewClient 构造带 SSRF 防护的 TikTok 客户端。
func NewClient() *Client {
	return &Client{HTTPClient: safeclient.NewSafeHTTPClient(45*time.Second, false)}
}

// ContentAdapter 是 TikTok 的统一内容 resolver。
type ContentAdapter struct{ client *Client }

// NewContentAdapter 构造统一内容 resolver。
func NewContentAdapter(c *Client) *ContentAdapter { return &ContentAdapter{client: c} }

// Resolve 实现 adapter.ContentResolver。
func (a *ContentAdapter) Resolve(ctx context.Context, input adapter.Input) (adapter.ResolvedContent, error) {
	raw := input.URL
	if strings.TrimSpace(raw) == "" {
		raw = input.RawInput
	}
	if a == nil || a.client == nil {
		return adapter.ResolvedContent{}, errors.New("tiktok: resolver unavailable")
	}
	return a.client.ResolveContent(ctx, raw)
}

var _ adapter.ContentResolver = (*ContentAdapter)(nil)

// MediaCookie 返回下载该媒体地址时需要附带的 Cookie 头；仅对 tiktok.com 下的地址生效。
func (c *Client) MediaCookie(mediaURL string) string {
	parsed, err := url.Parse(mediaURL)
	if err != nil || !hostIsTikTok(parsed.Hostname()) {
		return ""
	}
	v, ok := c.cookies.Load(mediaURL)
	if !ok {
		return ""
	}
	entry := v.(cookieEntry)
	if time.Now().After(entry.expires) {
		c.cookies.Delete(mediaURL)
		return ""
	}
	return entry.header
}

// ResolveContent 解析 TikTok 链接为统一内容模型。
func (c *Client) ResolveContent(ctx context.Context, rawInput string) (adapter.ResolvedContent, error) {
	item, cookie, err := c.FetchItem(ctx, rawInput)
	if err != nil {
		return adapter.ResolvedContent{}, err
	}
	content := contentMetadata(item)
	if len(item.Images) > 0 {
		err = c.resolveImages(ctx, item, cookie, &content)
	} else {
		err = c.resolveVideo(ctx, item, cookie, &content)
	}
	if err != nil {
		return content, err
	}
	c.pruneCookies()
	for _, m := range content.Media {
		for _, v := range m.URLVariants {
			if cookie != "" {
				c.cookies.Store(v.URL, cookieEntry{header: cookie, expires: time.Now().Add(cookieTTL)})
			}
		}
	}
	return content, nil
}

// FetchItem 获取作品数据，返回作品与媒体下载所需的 Cookie 头。
func (c *Client) FetchItem(ctx context.Context, rawInput string) (Item, string, error) {
	requestURL := NormalizeInput(rawInput)
	if !safeclient.AllowedURL(requestURL, PageDomains, c.AllowPrivateNetworks) {
		return Item{}, "", errors.New("tiktok: blocked page host")
	}
	jar, _ := cookiejar.New(nil)
	body, finalURL, err := c.fetchPage(ctx, jar, requestURL)
	if err != nil {
		return Item{}, "", err
	}
	id := ContentID(requestURL)
	if id == "" {
		id = ContentID(finalURL)
	}
	item, extractErr := ExtractItem(body, id)
	if extractErr == nil {
		return item, cookieHeader(jar, finalURL), nil
	}
	if errors.Is(extractErr, ErrAgeRestricted) {
		return c.fetchWithLogin(ctx, id)
	}
	if errors.Is(extractErr, ErrContentUnavailable) || id == "" {
		if id == "" && errors.Is(extractErr, ErrDataNotFound) {
			return Item{}, "", errors.New("tiktok: content id not found in link")
		}
		return Item{}, "", extractErr
	}
	// 短链接可能跳到 /photo/ 等不带 SSR 数据的页面，用规范 /video/ 页面再试一次。
	canonical := videoURL("", id)
	if canonical != finalURL && canonical != requestURL {
		if body2, final2, err2 := c.fetchPage(ctx, jar, canonical); err2 == nil {
			item, extractErr = ExtractItem(body2, id)
			if extractErr == nil {
				return item, cookieHeader(jar, final2), nil
			}
			if errors.Is(extractErr, ErrAgeRestricted) {
				return c.fetchWithLogin(ctx, id)
			}
			if errors.Is(extractErr, ErrContentUnavailable) {
				return Item{}, "", extractErr
			}
		}
	}
	if c.Browser == nil {
		return Item{}, "", extractErr
	}
	payload, cookie, browserErr := c.Browser.FetchPage(ctx, id)
	if browserErr != nil {
		return Item{}, "", errors.Join(extractErr, fmt.Errorf("tiktok: browser fallback: %w", browserErr))
	}
	item, err = ExtractItemFromJSON(payload, id)
	if errors.Is(err, ErrAgeRestricted) {
		return c.fetchWithLogin(ctx, id)
	}
	if err != nil {
		return Item{}, "", err
	}
	return item, filterMediaCookie(cookie), nil
}

// ErrLoginCookieRejected 表示已使用登录 Cookie，但 TikTok 仍未返回视频。
var ErrLoginCookieRejected = fmt.Errorf("%w: 已使用 TikTok 登录 Cookie，但仍无法获取视频。请确认 Cookie 未过期（重新复制一次），并且该账号已登录、已满 18 岁并能在网页上播放这个作品", ErrContentUnavailable)

// fetchWithLogin 带上用户提供的登录 Cookie 重新请求作品页。
// 返回的媒体 Cookie 只保留访客类 Cookie，登录凭据不会被缓存、写入历史或发往媒体 CDN。
func (c *Client) fetchWithLogin(ctx context.Context, id string) (Item, string, error) {
	login := ""
	if c.LoginCookie != nil {
		login = NormalizeLoginCookie(c.LoginCookie())
	}
	if login == "" {
		return Item{}, "", ErrAgeRestricted
	}
	jar, _ := cookiejar.New(nil)
	setCookieHeader(jar, login)
	body, finalURL, err := c.fetchPage(ctx, jar, videoURL("", id))
	if err != nil {
		return Item{}, "", err
	}
	item, err := ExtractItem(body, id)
	if errors.Is(err, ErrAgeRestricted) || errors.Is(err, ErrDataNotFound) {
		return Item{}, "", ErrLoginCookieRejected
	}
	if err != nil {
		return Item{}, "", err
	}
	return item, cookieHeader(jar, finalURL), nil
}

// NormalizeLoginCookie 接受浏览器开发者工具中复制的整段 Cookie 请求头（可带 "Cookie:" 前缀、可多行），
// 或者单独的 sessionid 值。以 # 开头的行视为注释。
func NormalizeLoginCookie(raw string) string {
	parts := make([]string, 0)
	for _, line := range strings.Split(raw, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		if len(line) >= 7 && strings.EqualFold(line[:7], "cookie:") {
			line = strings.TrimSpace(line[7:])
		}
		for _, p := range strings.Split(line, ";") {
			p = strings.TrimSpace(p)
			if p == "" {
				continue
			}
			if !strings.Contains(p, "=") {
				p = "sessionid=" + p
			}
			parts = append(parts, p)
		}
	}
	return strings.Join(parts, "; ")
}

// mediaCookieNames 是下载媒体所需的访客 Cookie；登录相关 Cookie 一律排除。
var mediaCookieNames = map[string]bool{"tt_chain_token": true, "ttwid": true, "tt_csrf_token": true}

func filterMediaCookie(header string) string {
	parts := make([]string, 0)
	for _, p := range strings.Split(header, ";") {
		name, _, ok := strings.Cut(strings.TrimSpace(p), "=")
		if ok && mediaCookieNames[name] {
			parts = append(parts, strings.TrimSpace(p))
		}
	}
	return strings.Join(parts, "; ")
}

func (c *Client) fetchPage(ctx context.Context, jar http.CookieJar, requestURL string) (string, string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, requestURL, nil)
	if err != nil {
		return "", "", errors.New("tiktok: page request invalid")
	}
	req.Header.Set("User-Agent", desktopUserAgent)
	req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
	req.Header.Set("Accept-Language", "en-US,en;q=0.9")
	resp, err := c.pageClient(jar).Do(req)
	if err != nil {
		return "", "", errors.New("tiktok: page request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", "", fmt.Errorf("tiktok: unexpected status %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxPageBytes+1))
	if err != nil {
		return "", "", errors.New("tiktok: page response read failed")
	}
	if len(body) > maxPageBytes {
		return "", "", errors.New("tiktok: page response too large")
	}
	finalURL := requestURL
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
	}
	return string(body), finalURL, nil
}

func (c *Client) pageClient(jar http.CookieJar) *http.Client {
	base := c.HTTPClient
	if base == nil {
		base = http.DefaultClient
	}
	client := *base
	client.Jar = jar
	client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) >= 8 {
			return errors.New("tiktok: too many redirects")
		}
		if !safeclient.AllowedURL(req.URL.String(), PageDomains, c.AllowPrivateNetworks) {
			return errors.New("tiktok: blocked redirect host")
		}
		return nil
	}
	return &client
}

func cookieHeader(jar http.CookieJar, pageURL string) string {
	parsed, err := url.Parse(pageURL)
	if err != nil {
		return ""
	}
	parts := make([]string, 0)
	for _, ck := range jar.Cookies(parsed) {
		if mediaCookieNames[ck.Name] {
			parts = append(parts, ck.Name+"="+ck.Value)
		}
	}
	return strings.Join(parts, "; ")
}

func (c *Client) pruneCookies() {
	now := time.Now()
	c.cookies.Range(func(k, v any) bool {
		if now.After(v.(cookieEntry).expires) {
			c.cookies.Delete(k)
		}
		return true
	})
}

func (c *Client) probeMedia(ctx context.Context, mediaURL, cookie string, image bool) (safeclient.MediaProbe, error) {
	if c.probe != nil {
		return c.probe(ctx, mediaURL, cookie, image)
	}
	if !safeclient.AllowedMediaURL(mediaURL, c.AllowPrivateNetworks) {
		return safeclient.MediaProbe{}, errors.New("tiktok: blocked media host")
	}
	base := c.HTTPClient
	if base == nil {
		base = http.DefaultClient
	}
	client := *base
	client.CheckRedirect = nil
	if cookie != "" {
		// 通过 Cookie jar 附带 Cookie：只发给 tiktok.com 下的媒体镜像，跳转到其他 CDN 时不会泄漏。
		if jar, err := cookiejar.New(nil); err == nil {
			setCookieHeader(jar, cookie)
			client.Jar = jar
		}
	}
	var types []string
	if image {
		types = []string{"image/", "application/octet-stream"}
	}
	return safeclient.ProbeTrustedMedia(ctx, safeclient.MediaProbeRequest{
		URL: mediaURL, Referer: referer, UserAgent: desktopUserAgent, HTTPClient: &client,
		Timeout: 45 * time.Second, AllowPrivateNetworks: c.AllowPrivateNetworks, AllowedContentTypePrefixes: types,
	})
}

func setCookieHeader(jar http.CookieJar, header string) {
	target, _ := url.Parse("https://www.tiktok.com/")
	cookies := make([]*http.Cookie, 0)
	for _, part := range strings.Split(header, ";") {
		name, value, ok := strings.Cut(strings.TrimSpace(part), "=")
		if !ok || name == "" {
			continue
		}
		cookies = append(cookies, &http.Cookie{Name: name, Value: value, Domain: ".tiktok.com", Path: "/"})
	}
	jar.SetCookies(target, cookies)
}

func contentMetadata(item Item) adapter.ResolvedContent {
	title := firstLine(item.Desc, 80)
	content := adapter.ResolvedContent{
		Platform:          Platform,
		PlatformContentID: item.ID,
		CanonicalURL:      CanonicalURL(item),
		ContentKind:       adapter.ContentKindVideo,
		PrimaryMediaType:  adapter.MediaTypeVideo,
		Title:             title,
		Body:              item.Desc,
		FusedText:         item.Desc,
		Topics:            append([]string(nil), item.Topics...),
		Mentions:          append([]string(nil), item.Mentions...),
		ParseStatus:       adapter.ParseStatusReady,
	}
	if title == "" {
		content.Warnings = append(content.Warnings, "missing_title")
	}
	if item.AuthorID != "" || item.AuthorNickname != "" || item.AuthorUniqueID != "" {
		nickname := item.AuthorNickname
		if nickname == "" {
			nickname = item.AuthorUniqueID
		}
		profile := ""
		if item.AuthorUniqueID != "" {
			profile = "https://www.tiktok.com/@" + item.AuthorUniqueID
		}
		content.Author = &adapter.ContentAuthor{PlatformAuthorID: item.AuthorID, Nickname: nickname, AvatarURL: item.AuthorAvatarURL, ProfileURL: profile}
	} else {
		content.Warnings = append(content.Warnings, "missing_author")
	}
	if m := item.Metrics; m != nil {
		metrics, err := adapter.NormalizeContentMetrics(Platform, &adapter.ContentMetrics{
			ViewCount: m.PlayCount, LikeCount: m.LikeCount, CommentCount: m.CommentCount, ShareCount: m.ShareCount, CollectCount: m.CollectCount,
		})
		if err == nil {
			content.Metrics = metrics
		}
	}
	if !item.CreateTime.IsZero() {
		content.PublishedAt = item.CreateTime.Unix()
	}
	if item.AuthorUniqueID != "" {
		content.PlatformExtra = map[string]any{"author_unique_id": item.AuthorUniqueID}
	}
	return content
}

func (c *Client) resolveVideo(ctx context.Context, item Item, cookie string, content *adapter.ResolvedContent) error {
	mediaID := stableID("media", item.ID, "video", "0")
	filename := baseFilename(item)
	variants := make([]adapter.MediaURLVariant, 0, len(item.Videos))
	dropped := 0
	for _, cand := range item.Videos {
		var ok bool
		for _, mirror := range cand.Mirrors {
			probe, err := c.probeMedia(ctx, mirror, cookie, false)
			if err != nil {
				continue
			}
			size := probe.FileSizeBytes
			if size <= 0 {
				size = cand.SizeBytes
			}
			watermarked := cand.Watermarked
			variants = append(variants, adapter.MediaURLVariant{
				VariantID:       stableID("variant", mediaID, cand.FormatID),
				RenditionID:     stableID("rendition", mediaID, cand.FormatID, cand.Codec, fmt.Sprint(cand.BitrateBPS)),
				DeliveryGroupID: stableID("group", mediaID, cand.Quality, fmt.Sprint(cand.Width, cand.Height, watermarked)),
				URL:             mirror, Source: "tiktok_" + cand.FormatID, Quality: cand.Quality, FormatID: cand.FormatID,
				MimeType: probe.ContentType, Codec: cand.Codec, Width: int32(cand.Width), Height: int32(cand.Height),
				DurationMS: item.DurationMS, Watermarked: &watermarked, FileSizeBytes: size, BitrateBPS: cand.BitrateBPS,
				Filename: filename + suffix(cand) + ".mp4",
			})
			ok = true
			break
		}
		if !ok {
			dropped++
		}
	}
	if len(variants) == 0 {
		content.Warnings = append(content.Warnings, "partial_media")
		return errors.New("tiktok: no playable video media available")
	}
	if dropped > 0 {
		content.Warnings = append(content.Warnings, "partial_media")
	}
	variants[0].IsPrimary = true
	primary := adapter.ContentMedia{
		MediaID: mediaID, Position: 0, MediaType: adapter.MediaTypeVideo, Role: adapter.MediaRolePrimary,
		Width: variants[0].Width, Height: variants[0].Height, DurationMS: item.DurationMS,
		MimeType: variants[0].MimeType, Format: "mp4", Quality: variants[0].Quality,
		Watermarked: variants[0].Watermarked, URLVariants: variants,
	}
	content.Media = []adapter.ContentMedia{primary}
	if cover := c.probeImageVariants(ctx, item.CoverURLs, "", stableID("media", item.ID, "cover", "0"), item.ID+"_cover", int32(item.Width), int32(item.Height)); len(cover) > 0 {
		content.Media = []adapter.ContentMedia{{
			MediaID: stableID("media", item.ID, "cover", "0"), Position: 0, MediaType: adapter.MediaTypeImage, Role: adapter.MediaRoleCover,
			Width: int32(item.Width), Height: int32(item.Height), MimeType: cover[0].MimeType, Format: formatFromMime(cover[0].MimeType),
			Quality: "PLATFORM_COVER", URLVariants: cover,
		}, primary}
	} else {
		content.Warnings = append(content.Warnings, "cover_unavailable")
	}
	return nil
}

func (c *Client) resolveImages(ctx context.Context, item Item, cookie string, content *adapter.ResolvedContent) error {
	content.ContentKind = adapter.ContentKindImageNote
	content.PrimaryMediaType = adapter.MediaTypeImage
	dropped := 0
	for i, img := range item.Images {
		mediaID := stableID("media", item.ID, "image", fmt.Sprint(i))
		variants := c.probeImageVariants(ctx, img.Mirrors, cookie, mediaID, fmt.Sprintf("%s_%02d", item.ID, i+1), int32(img.Width), int32(img.Height))
		if len(variants) == 0 {
			dropped++
			continue
		}
		content.Media = append(content.Media, adapter.ContentMedia{
			MediaID: mediaID, Position: int32(i), MediaType: adapter.MediaTypeImage, Role: adapter.MediaRoleVora,
			Width: int32(img.Width), Height: int32(img.Height), MimeType: variants[0].MimeType, Format: formatFromMime(variants[0].MimeType),
			URLVariants: variants,
		})
	}
	if len(content.Media) == 0 {
		content.Warnings = append(content.Warnings, "partial_media")
		return errors.New("tiktok: no image media available")
	}
	if dropped > 0 {
		content.Warnings = append(content.Warnings, "partial_media")
	}
	return nil
}

// probeImageVariants 依次探测镜像，保留所有可用镜像，第一个作为默认版本。
func (c *Client) probeImageVariants(ctx context.Context, mirrors []string, cookie, mediaID, name string, width, height int32) []adapter.MediaURLVariant {
	out := make([]adapter.MediaURLVariant, 0, len(mirrors))
	for i, mirror := range mirrors {
		probe, err := c.probeMedia(ctx, mirror, cookie, true)
		if err != nil {
			continue
		}
		formatID := fmt.Sprintf("image_m%d", i)
		out = append(out, adapter.MediaURLVariant{
			VariantID: stableID("variant", mediaID, formatID), RenditionID: stableID("rendition", mediaID, "image"),
			DeliveryGroupID: stableID("group", mediaID, "image"), URL: mirror, Source: "tiktok_" + formatID, FormatID: formatID,
			MimeType: probe.ContentType, Width: width, Height: height, FileSizeBytes: probe.FileSizeBytes,
			IsPrimary: len(out) == 0, Filename: name + extFromMime(probe.ContentType),
		})
	}
	return out
}

// suffix 让同一作品的不同版本文件名互不重复，例如 _1080p_h265_1094k。
func suffix(c VideoCandidate) string {
	if c.Watermarked {
		return "_watermarked"
	}
	parts := make([]string, 0, 3)
	if c.Quality != "" {
		parts = append(parts, safeToken(c.Quality))
	}
	if c.Codec != "" {
		parts = append(parts, c.Codec)
	}
	if c.BitrateBPS > 0 {
		parts = append(parts, strconv.FormatInt(c.BitrateBPS/1000, 10)+"k")
	}
	if len(parts) == 0 {
		return "_" + safeToken(c.FormatID)
	}
	return "_" + strings.Join(parts, "_")
}

var unsafeNameRE = regexp.MustCompile(`[\x00-\x1f\\/:*?"<>|#]+`)

func baseFilename(item Item) string {
	date := "unknown_date"
	if !item.CreateTime.IsZero() {
		date = item.CreateTime.Format("20060102")
	}
	title := strings.TrimSpace(unsafeNameRE.ReplaceAllString(firstLine(item.Desc, 60), "_"))
	title = strings.Trim(regexp.MustCompile(`\s+`).ReplaceAllString(title, " "), " .")
	if title == "" {
		return fmt.Sprintf("%s_%s", date, item.ID)
	}
	return fmt.Sprintf("%s_%s_%s", date, item.ID, title)
}

func firstLine(text string, limit int) string {
	text = strings.TrimSpace(text)
	if i := strings.IndexAny(text, "\r\n"); i >= 0 {
		text = strings.TrimSpace(text[:i])
	}
	if r := []rune(text); len(r) > limit {
		return string(r[:limit])
	}
	return text
}

func stableID(parts ...string) string {
	sum := sha256.Sum256([]byte("tiktok\x00" + strings.Join(parts, "\x00")))
	return hex.EncodeToString(sum[:])[:24]
}

func formatFromMime(mime string) string {
	switch {
	case strings.Contains(mime, "webp"):
		return "webp"
	case strings.Contains(mime, "png"):
		return "png"
	case strings.Contains(mime, "heic"):
		return "heic"
	case strings.HasPrefix(mime, "image/"):
		return "jpeg"
	case strings.HasPrefix(mime, "video/"):
		return "mp4"
	}
	return ""
}

func extFromMime(mime string) string {
	switch formatFromMime(mime) {
	case "webp":
		return ".webp"
	case "png":
		return ".png"
	case "heic":
		return ".heic"
	}
	return ".jpg"
}
