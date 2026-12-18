package douyin

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	safeclient "vora-agent/content-resolver/internal/client"
)

const mobileUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
const androidAppUserAgent = "com.ss.android.ugc.aweme/320901 (Linux; U; Android 12; zh_CN; Pixel 5; Build/SP1A.210812.015; Cronet/TTNetVersion)"
const maxPageBytes = 4 << 20

// 默认 Douyin 固定入口域名 allowlist，仅用于页面和 app detail API。
var (
	DefaultPageDomains   = []string{"douyin.com", "iesdouyin.com"}
	DefaultDetailDomains = []string{"snssdk.com"}
)

// Client 是服务私有 Douyin adapter，负责平台请求、候选选择和媒体探测。
type Client struct {
	HTTPClient           *http.Client
	AllowedPageDomains   []string
	AllowedDetailDomains []string
	AllowPrivateNetworks bool
	// WebDetail 是网页播放备用路径；为 nil 时只使用分享页与 app detail。
	WebDetail WebDetailFetcher
}

// ResolvedVideo 是 Douyin adapter 输出的内部解析结果。
type ResolvedVideo struct {
	Item          Item
	MediaURL      string
	Referer       string
	Filename      string
	FormatID      string
	FileSizeBytes int64
	Variants      []VariantCandidate
}

// VariantCandidate 是探测成功的单条播放候选。
type VariantCandidate struct {
	FormatID      string
	URL           string
	Referer       string
	IsWatermarked bool
	FileSizeBytes int64
	Width         int32
	Height        int32
	FPS           float64
}

// NewClient 构造带默认 SSRF 防护的 Douyin adapter。
func NewClient() *Client {
	return &Client{
		HTTPClient:           safeclient.NewSafeHTTPClient(45*time.Second, false),
		AllowedPageDomains:   append([]string(nil), DefaultPageDomains...),
		AllowedDetailDomains: append([]string(nil), DefaultDetailDomains...),
	}
}

// Resolve 解析 Douyin 输入，优先 Web router data，必要时使用 app detail 刷新无水印候选。
func (c *Client) Resolve(ctx context.Context, rawInput string) (ResolvedVideo, error) {
	item, referer, err := c.FetchItem(ctx, rawInput)
	if err != nil {
		return ResolvedVideo{}, err
	}
	resolved, errorsSeen, ok := c.resolveFromItem(ctx, item, referer)
	if ok {
		return resolved, nil
	}
	if item.ID != "" {
		appItem, err := c.FetchAppDetailItem(ctx, item.ID)
		if err != nil {
			errorsSeen = append(errorsSeen, err.Error())
		} else {
			appItem = mergeItemMetadata(appItem, item)
			if resolved, appErrors, ok := c.resolveFromItem(ctx, appItem, refererForItem(appItem, referer)); ok {
				return resolved, nil
			} else {
				errorsSeen = append(errorsSeen, appErrors...)
			}
		}
	}
	if len(errorsSeen) == 0 {
		return ResolvedVideo{}, errors.New("douyin: no non-watermarked play url found")
	}
	return ResolvedVideo{}, errors.New(strings.Join(errorsSeen, "; "))
}

func (c *Client) resolveFromItem(ctx context.Context, item Item, referer string) (ResolvedVideo, []string, bool) {
	var errorsSeen []string
	variants := make([]VariantCandidate, 0)
	var primary ResolvedVideo
	primaryFound := false
	itemReferer := refererForItem(item, referer)
	filename := Filename(item)
	collect := func(watermarkedOnly bool) {
		for _, candidate := range PlayURLs(item) {
			if candidate.IsWatermarked != watermarkedOnly {
				continue
			}
			probe, err := c.probeMedia(ctx, candidate.URL, itemReferer)
			if err != nil {
				errorsSeen = append(errorsSeen, "douyin: media candidate rejected")
				continue
			}
			variants = append(variants, VariantCandidate{
				FormatID:      safeFormatID(candidate.FormatID),
				URL:           candidate.URL,
				Referer:       itemReferer,
				IsWatermarked: candidate.IsWatermarked,
				FileSizeBytes: probe.FileSizeBytes,
				Width:         int32(item.Width),
				Height:        int32(item.Height),
				FPS:           item.FPS,
			})
			if !watermarkedOnly && !primaryFound {
				primary = ResolvedVideo{
					Item: item, MediaURL: candidate.URL, Referer: itemReferer,
					Filename: filename, FormatID: safeFormatID(candidate.FormatID), FileSizeBytes: probe.FileSizeBytes,
				}
				primaryFound = true
			}
		}
	}
	collect(false)
	collect(true)
	if primaryFound {
		primary.Variants = variants
		return primary, nil, true
	}
	return ResolvedVideo{}, errorsSeen, false
}

func (c *Client) probeMedia(ctx context.Context, mediaURL, referer string) (safeclient.MediaProbe, error) {
	return c.probeMediaWithTypes(ctx, mediaURL, referer, nil)
}

func (c *Client) probeImage(ctx context.Context, mediaURL, referer string) (safeclient.MediaProbe, error) {
	return c.probeMediaWithTypes(ctx, mediaURL, referer, []string{"image/", "application/octet-stream"})
}

func (c *Client) probeMediaWithTypes(ctx context.Context, mediaURL, referer string, contentTypes []string) (safeclient.MediaProbe, error) {
	if !safeclient.AllowedMediaURL(mediaURL, c.AllowPrivateNetworks) {
		return safeclient.MediaProbe{}, errors.New("douyin: blocked media host")
	}
	return safeclient.ProbeTrustedMedia(ctx, safeclient.MediaProbeRequest{
		URL:                        mediaURL,
		Referer:                    referer,
		UserAgent:                  mobileUserAgent,
		HTTPClient:                 c.HTTPClient,
		Timeout:                    45 * time.Second,
		AllowPrivateNetworks:       c.AllowPrivateNetworks,
		AllowedContentTypePrefixes: contentTypes,
	})
}

// FetchItem 拉取 Douyin 页面并抽取页面 router data。
func (c *Client) FetchItem(ctx context.Context, rawInput string) (Item, string, error) {
	requestURL := NormalizeInput(rawInput)
	if !safeclient.AllowedURL(requestURL, c.pageDomains(), c.AllowPrivateNetworks) {
		return Item{}, "", errors.New("douyin: blocked page host")
	}
	body, finalURL, err := c.fetchText(ctx, requestURL, "")
	if err != nil {
		return Item{}, "", err
	}
	expectedID := contentIDFromInput(requestURL)
	if expectedID == "" {
		expectedID = contentIDFromInput(finalURL)
	}
	item, err := ExtractItemForID(body, expectedID)
	if err == nil {
		return item, finalURL, nil
	}
	if expectedID == "" {
		return Item{}, "", err
	}
	appItem, appErr := c.FetchAppDetailItem(ctx, expectedID)
	if appErr == nil {
		return appItem, finalURL, nil
	}
	if c.WebDetail == nil {
		return Item{}, "", errors.Join(err, appErr)
	}
	webItem, webErr := c.FetchWebDetailItem(ctx, expectedID)
	if webErr == nil {
		return webItem, CanonicalURL(webItem), nil
	}
	// 以网页路径的结论为准：app detail 的过滤只说明该来源受限，不代表作品不可见。
	return Item{}, "", errors.Join(err, errors.New(appErr.Error()), webErr)
}

// FetchWebDetailItem 通过网页播放路径取得作品详情；当前仅支持普通视频。
func (c *Client) FetchWebDetailItem(ctx context.Context, videoID string) (Item, error) {
	if c.WebDetail == nil {
		return Item{}, errors.New("douyin: browser fallback unavailable")
	}
	body, err := c.WebDetail.FetchWebDetail(ctx, videoID)
	if err != nil {
		return Item{}, fmt.Errorf("douyin: browser fallback: %w", err)
	}
	item, err := ExtractWebDetailItem(body, videoID)
	if err != nil {
		return Item{}, err
	}
	if len(item.Images) > 0 {
		return Item{}, errors.New("douyin: browser fallback supports video only")
	}
	return item, nil
}

// FetchAppDetailItem 通过 Douyin app detail 接口补充无水印候选。
func (c *Client) FetchAppDetailItem(ctx context.Context, videoID string) (Item, error) {
	if !isVideoID(strings.TrimSpace(videoID)) {
		return Item{}, errors.New("douyin: invalid content id")
	}
	detailURL := appDetailURL(videoID)
	if !safeclient.AllowedURL(detailURL, c.detailDomains(), c.AllowPrivateNetworks) {
		return Item{}, errors.New("douyin: blocked app detail host")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, detailURL, nil)
	if err != nil {
		return Item{}, err
	}
	setAppHeaders(req)
	resp, err := c.httpClientForDomains(c.detailDomains()).Do(req)
	if err != nil {
		return Item{}, errors.New("douyin: app detail request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return Item{}, fmt.Errorf("douyin: app detail status %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxPageBytes+1))
	if err != nil {
		return Item{}, errors.New("douyin: app detail response read failed")
	}
	if len(body) > maxPageBytes {
		return Item{}, errors.New("douyin: app detail response too large")
	}
	return ExtractAppDetailItem(string(body))
}

func (c *Client) fetchText(ctx context.Context, requestURL, referer string) (string, string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, requestURL, nil)
	if err != nil {
		return "", "", errors.New("douyin: page request invalid")
	}
	setHeaders(req, referer)
	resp, err := c.httpClientForDomains(c.pageDomains()).Do(req)
	if err != nil {
		return "", "", errors.New("douyin: page request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", "", fmt.Errorf("douyin: unexpected status %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxPageBytes+1))
	if err != nil {
		return "", "", errors.New("douyin: page response read failed")
	}
	if len(body) > maxPageBytes {
		return "", "", errors.New("douyin: page response too large")
	}
	finalURL := requestURL
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
	}
	return string(body), finalURL, nil
}

func (c *Client) httpClientForDomains(allowedDomains []string) *http.Client {
	base := c.HTTPClient
	if base == nil {
		base = http.DefaultClient
	}
	client := *base
	originalRedirect := base.CheckRedirect
	client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) >= 5 {
			return errors.New("douyin: too many redirects")
		}
		if !safeclient.AllowedURL(req.URL.String(), allowedDomains, c.AllowPrivateNetworks) {
			return errors.New("douyin: blocked redirect host")
		}
		if originalRedirect != nil {
			return originalRedirect(req, via)
		}
		return nil
	}
	return &client
}

func (c *Client) pageDomains() []string {
	if len(c.AllowedPageDomains) > 0 {
		return c.AllowedPageDomains
	}
	return DefaultPageDomains
}

func (c *Client) detailDomains() []string {
	if len(c.AllowedDetailDomains) > 0 {
		return c.AllowedDetailDomains
	}
	return DefaultDetailDomains
}

func setHeaders(req *http.Request, referer string) {
	req.Header.Set("User-Agent", mobileUserAgent)
	req.Header.Set("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8")
	req.Header.Set("Accept", "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8")
	if referer != "" {
		req.Header.Set("Referer", referer)
	}
}

func setAppHeaders(req *http.Request) {
	req.Header.Set("User-Agent", androidAppUserAgent)
	req.Header.Set("Accept", "application/json")
	req.Header.Set("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8")
}

func appDetailURL(videoID string) string {
	values := url.Values{}
	values.Set("aweme_id", videoID)
	values.Set("aid", "1128")
	values.Set("app_name", "aweme")
	values.Set("version_name", "32.9.0")
	values.Set("version_code", "320900")
	values.Set("device_platform", "android")
	values.Set("os", "android")
	values.Set("ssmix", "a")
	values.Set("device_type", "Pixel 5")
	values.Set("os_version", "12")
	values.Set("channel", "googleplay")
	values.Set("ac", "wifi")
	values.Set("device_id", "70039083151")
	values.Set("iid", "2744832902828125")
	values.Set("openudid", "338803367b93a120")
	values.Set("manifest_version_code", "320900")
	values.Set("resolution", "1080*1920")
	values.Set("dpi", "480")
	return "https://aweme.snssdk.com/aweme/v1/aweme/detail/?" + values.Encode()
}

// Filename 根据平台创建时间、视频 ID 和标题生成安全下载文件名。
func Filename(item Item) string {
	date := "unknown_date"
	if !item.CreateTime.IsZero() {
		date = item.CreateTime.Format("20060102")
	}
	title := safeComponent(item.Title, item.ID, 60)
	id := safeComponent(item.ID, "unknown_id", 40)
	return fmt.Sprintf("%s_%s_%s.mp4", date, id, title)
}

func refererForItem(item Item, fallback string) string {
	if canonicalURL := CanonicalURL(item); canonicalURL != "" {
		return canonicalURL
	}
	return fallback
}

func mergeItemMetadata(item Item, fallback Item) Item {
	if item.Title == "" {
		item.Title = fallback.Title
	}
	if item.Author == "" {
		item.Author = fallback.Author
	}
	if item.Body == "" {
		item.Body = fallback.Body
	}
	if item.AuthorID == "" {
		item.AuthorID = fallback.AuthorID
	}
	if item.AuthorAvatarURL == "" {
		item.AuthorAvatarURL = fallback.AuthorAvatarURL
	}
	if item.AuthorProfileURL == "" {
		item.AuthorProfileURL = fallback.AuthorProfileURL
	}
	if item.CreateTime.IsZero() {
		item.CreateTime = fallback.CreateTime
	}
	if item.Width == 0 {
		item.Width = fallback.Width
	}
	if item.Height == 0 {
		item.Height = fallback.Height
	}
	if item.FPS == 0 {
		item.FPS = fallback.FPS
	}
	if item.DurationMS == 0 {
		item.DurationMS = fallback.DurationMS
	}
	if item.CoverURL == "" {
		item.CoverURL = fallback.CoverURL
	}
	if len(item.Topics) == 0 {
		item.Topics = fallback.Topics
	}
	if len(item.Mentions) == 0 {
		item.Mentions = fallback.Mentions
	}
	if item.Metrics == nil {
		item.Metrics = fallback.Metrics
	}
	if item.AwemeType == 0 {
		item.AwemeType = fallback.AwemeType
	}
	return item
}

func contentIDFromInput(value string) string {
	cleaned := cleanInput(value)
	if isVideoID(cleaned) {
		return cleaned
	}
	parsed, err := url.Parse(cleaned)
	if err != nil {
		return ""
	}
	if match := contentPathRE.FindStringSubmatch(parsed.Path); len(match) == 4 && isVideoID(match[3]) {
		return match[3]
	}
	for key := range videoIDQueryKeys {
		if id := parsed.Query().Get(key); isVideoID(id) {
			return id
		}
	}
	return ""
}

func safeFormatID(value string) string {
	return safeComponent(strings.TrimSpace(value), "media", 40)
}

func safeComponent(value, fallback string, limit int) string {
	text := value
	if text == "" {
		text = fallback
	}
	text = regexp.MustCompile(`[\x00-\x1f\\/:*?"<>|]+`).ReplaceAllString(text, "_")
	text = regexp.MustCompile(`\s+`).ReplaceAllString(text, " ")
	text = strings.Trim(text, " .")
	if text == "" {
		text = fallback
	}
	if len([]rune(text)) <= limit {
		return text
	}
	return string([]rune(text)[:limit])
}
