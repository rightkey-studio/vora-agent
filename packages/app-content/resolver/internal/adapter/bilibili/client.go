package bilibili

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	safeclient "vora-agent/content-resolver/internal/client"
)

const (
	defaultTimeout = 45 * time.Second
	defaultAPIBase = "https://api.bilibili.com"
	userAgent      = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
)

var (
	defaultPageDomains = []string{"b23.tv", "bilibili.com"}
	defaultAPIDomains  = []string{"api.bilibili.com"}
	bvidRE             = regexp.MustCompile(`(?i)BV[0-9A-Za-z]+`)
)

// Client 使用 Bilibili public API 解析公开视频。
type Client struct {
	APIBase              string
	HTTPClient           *http.Client
	AllowedPageDomains   []string
	AllowedAPIDomains    []string
	AllowPrivateNetworks bool

	httpClient *http.Client
	probeMedia func(context.Context, string, string) (safeclient.MediaProbe, error)
}

// NewClient 构造 Bilibili adapter。
func NewClient() *Client {
	return &Client{
		APIBase:            defaultAPIBase,
		HTTPClient:         safeclient.NewSafeHTTPClient(defaultTimeout, false),
		AllowedPageDomains: append([]string(nil), defaultPageDomains...),
		AllowedAPIDomains:  append([]string(nil), defaultAPIDomains...),
	}
}

type qualityLevel struct {
	qn    string
	label string
}

// Best first: the first one the platform serves is the one downloaded.
var bilibiliQualityLevels = []qualityLevel{
	{qn: "80", label: "1080p"},
	{qn: "64", label: "720p"},
	{qn: "32", label: "480p"},
	{qn: "16", label: "360p"},
}

type probedPlayVariant struct {
	QN             string
	Label          string
	MediaURL       string
	DurlIndex      int
	MirrorSource   string
	MirrorPosition int
	Width          int32
	Height         int32
	FileSizeBytes  int64
	ContentType    string
	RedirectCount  int
	Duration       time.Duration
}

type playMediaCandidate struct {
	MediaURL       string
	DurlIndex      int
	MirrorSource   string
	MirrorPosition int
	FileSizeBytes  int64
}

const (
	bilibiliMirrorPrimary = "primary"
	bilibiliMirrorBackup  = "backup"
)

func (c *Client) collectProbedPlayVariants(ctx context.Context, bvid string, cid int64, referer string) ([]probedPlayVariant, error) {
	variants := make([]probedPlayVariant, 0, len(bilibiliQualityLevels))
	served := make(map[string]bool, len(bilibiliQualityLevels))
	for _, level := range bilibiliQualityLevels {
		if served[level.qn] {
			continue
		}
		playURL, err := c.fetchPlayURL(ctx, bvid, cid, level.qn)
		if err != nil {
			continue
		}
		// Asked for a quality it does not give a guest, the platform answers with a lower one.
		level = servedLevel(playURL.Quality, level)
		if served[level.qn] {
			continue
		}
		group := make([]probedPlayVariant, 0)
		for _, candidate := range playMediaCandidates(playURL) {
			probe, err := c.openMedia(ctx, candidate.MediaURL, referer)
			if err != nil {
				continue
			}
			if probe.FileSizeBytes <= 0 && candidate.FileSizeBytes > 0 {
				probe.FileSizeBytes = candidate.FileSizeBytes
			}
			height := qualityHeight(level.qn)
			group = append(group, probedPlayVariant{
				QN:             level.qn,
				Label:          level.label,
				MediaURL:       candidate.MediaURL,
				DurlIndex:      candidate.DurlIndex,
				MirrorSource:   candidate.MirrorSource,
				MirrorPosition: candidate.MirrorPosition,
				Height:         height,
				Width:          height * 16 / 9,
				FileSizeBytes:  probe.FileSizeBytes,
				ContentType:    probe.ContentType,
				RedirectCount:  probe.RedirectCount,
				Duration:       probe.Duration,
			})
		}
		served[level.qn] = len(group) > 0
		sortProbedPlayVariantsWithinDeliveryGroups(group)
		variants = append(variants, group...)
	}
	if len(variants) == 0 {
		return nil, errors.New("bilibili: no media format found")
	}
	return variants, nil
}

func servedLevel(quality int, asked qualityLevel) qualityLevel {
	for _, level := range bilibiliQualityLevels {
		if level.qn == strconv.Itoa(quality) {
			return level
		}
	}
	return asked
}

func sortProbedPlayVariantsWithinDeliveryGroups(variants []probedPlayVariant) {
	indicesByGroup := make(map[string][]int)
	groupOrder := make([]string, 0)
	for index := range variants {
		groupKey := bilibiliProbeDeliveryGroupKey(variants[index])
		if groupKey == "" {
			continue
		}
		if _, ok := indicesByGroup[groupKey]; !ok {
			groupOrder = append(groupOrder, groupKey)
		}
		indicesByGroup[groupKey] = append(indicesByGroup[groupKey], index)
	}
	for _, groupKey := range groupOrder {
		indices := indicesByGroup[groupKey]
		if len(indices) < 2 {
			continue
		}
		group := make([]probedPlayVariant, 0, len(indices))
		for _, index := range indices {
			group = append(group, variants[index])
		}
		sort.SliceStable(group, func(i, j int) bool {
			if group[i].RedirectCount != group[j].RedirectCount {
				return group[i].RedirectCount < group[j].RedirectCount
			}
			if group[i].Duration != group[j].Duration {
				return group[i].Duration < group[j].Duration
			}
			if group[i].MirrorSource != group[j].MirrorSource {
				return bilibiliMirrorSourceRank(group[i].MirrorSource) < bilibiliMirrorSourceRank(group[j].MirrorSource)
			}
			return group[i].MirrorPosition < group[j].MirrorPosition
		})
		for position, index := range indices {
			variants[index] = group[position]
		}
	}
}

func bilibiliProbeDeliveryGroupKey(variant probedPlayVariant) string {
	format := formatForContentType(variant.ContentType)
	if format == "" {
		return ""
	}
	return fmt.Sprintf("%s\x00%d\x00%s", variant.QN, variant.DurlIndex, format)
}

func bilibiliMirrorSourceRank(source string) int {
	if source == bilibiliMirrorPrimary {
		return 0
	}
	return 1
}

func playMediaCandidates(playURL playData) []playMediaCandidate {
	seen := make(map[string]struct{})
	candidates := make([]playMediaCandidate, 0)
	appendCandidate := func(rawURL, source string, durlIndex, position int, fileSize int64) {
		mediaURL := strings.TrimSpace(rawURL)
		if mediaURL == "" {
			return
		}
		key := fmt.Sprintf("%d\x00%s", durlIndex, mediaURL)
		if _, ok := seen[key]; ok {
			return
		}
		seen[key] = struct{}{}
		candidates = append(candidates, playMediaCandidate{
			MediaURL: mediaURL, DurlIndex: durlIndex, MirrorSource: source, MirrorPosition: position, FileSizeBytes: fileSize,
		})
	}
	for itemIndex, item := range playURL.Durl {
		appendCandidate(item.URL, bilibiliMirrorPrimary, itemIndex, 0, item.Size)
		for backupIndex, backupURL := range item.BackupURL {
			appendCandidate(backupURL, bilibiliMirrorBackup, itemIndex, backupIndex, item.Size)
		}
	}
	return candidates
}

func contentPlayVariantID(mediaID string, variant probedPlayVariant) string {
	base := mediaID + ":qn:" + variant.QN
	if variant.DurlIndex > 0 {
		base = fmt.Sprintf("%s:item:%d", base, variant.DurlIndex)
	}
	if variant.MirrorSource == bilibiliMirrorPrimary {
		return base
	}
	return fmt.Sprintf("%s:%s:%d", base, variant.MirrorSource, variant.MirrorPosition)
}

func qualityHeight(qn string) int32 {
	switch qn {
	case "16":
		return 360
	case "32":
		return 480
	case "64":
		return 720
	case "80":
		return 1080
	default:
		return 0
	}
}

func (c *Client) expandPageURL(ctx context.Context, rawURL string) (string, error) {
	if !hasHTTPScheme(rawURL) {
		rawURL = "https://" + rawURL
	}
	parsed, err := url.Parse(rawURL)
	if err != nil {
		return "", errors.New("bilibili: invalid url")
	}
	host := strings.TrimSuffix(strings.ToLower(parsed.Hostname()), ".")
	if host != "b23.tv" {
		return rawURL, nil
	}
	if !safeclient.AllowedURL(rawURL, c.pageDomains(), c.AllowPrivateNetworks) {
		return "", errors.New("bilibili: blocked short link host")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return "", err
	}
	setHeaders(req, "")
	resp, err := c.pageHTTPClient().Do(req)
	if err != nil {
		return "", errors.New("bilibili: short link request failed")
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 1))
	return resp.Request.URL.String(), nil
}

func (c *Client) fetchView(ctx context.Context, bvid string) (viewData, error) {
	values := url.Values{}
	values.Set("bvid", bvid)
	var payload viewResp
	if err := c.fetchJSON(ctx, "/x/web-interface/view", values, &payload); err != nil {
		return viewData{}, err
	}
	if payload.Code != 0 {
		return viewData{}, errors.New("bilibili: view api rejected request")
	}
	return payload.Data, nil
}

func (c *Client) fetchPlayURL(ctx context.Context, bvid string, cid int64, qn string) (playData, error) {
	values := url.Values{}
	values.Set("bvid", bvid)
	values.Set("cid", strconv.FormatInt(cid, 10))
	values.Set("fnval", "0")
	values.Set("platform", "html5")
	if strings.TrimSpace(qn) == "" {
		qn = "16"
	}
	values.Set("qn", qn)
	var payload playResp
	if err := c.fetchJSON(ctx, "/x/player/playurl", values, &payload); err != nil {
		return playData{}, err
	}
	if payload.Code != 0 {
		return playData{}, errors.New("bilibili: playurl api rejected request")
	}
	return payload.Data, nil
}

func (c *Client) fetchJSON(ctx context.Context, path string, values url.Values, out any) error {
	base := strings.TrimRight(firstNonEmpty(c.APIBase, defaultAPIBase), "/")
	requestURL := base + path + "?" + values.Encode()
	if !safeclient.AllowedURL(requestURL, c.apiDomains(), c.AllowPrivateNetworks) {
		return errors.New("bilibili: blocked api host")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, requestURL, nil)
	if err != nil {
		return err
	}
	setHeaders(req, "https://www.bilibili.com/")
	resp, err := c.http().Do(req)
	if err != nil {
		return errors.New("bilibili: api request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("bilibili: api status %d", resp.StatusCode)
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(out); err != nil {
		return errors.New("bilibili: invalid api json")
	}
	return nil
}

func (c *Client) openMedia(ctx context.Context, mediaURL, referer string) (safeclient.MediaProbe, error) {
	return c.openMediaWithTypes(ctx, mediaURL, referer, nil)
}

func (c *Client) openImage(ctx context.Context, mediaURL, referer string) (safeclient.MediaProbe, error) {
	return c.openMediaWithTypes(ctx, mediaURL, referer, []string{"image/", "application/octet-stream"})
}

func (c *Client) openMediaWithTypes(ctx context.Context, mediaURL, referer string, contentTypes []string) (safeclient.MediaProbe, error) {
	if !safeclient.AllowedMediaURL(mediaURL, c.AllowPrivateNetworks) {
		return safeclient.MediaProbe{}, errors.New("bilibili: blocked media host")
	}
	if c.probeMedia != nil && len(contentTypes) == 0 {
		return c.probeMedia(ctx, mediaURL, referer)
	}
	return safeclient.ProbeTrustedMedia(ctx, safeclient.MediaProbeRequest{
		URL:                        mediaURL,
		Referer:                    referer,
		UserAgent:                  userAgent,
		HTTPClient:                 c.http(),
		Timeout:                    defaultTimeout,
		AllowPrivateNetworks:       c.AllowPrivateNetworks,
		AllowedContentTypePrefixes: contentTypes,
	})
}

func (c *Client) http() *http.Client {
	if c.httpClient != nil {
		return c.httpClient
	}
	if c.HTTPClient != nil {
		return c.HTTPClient
	}
	return safeclient.NewSafeHTTPClient(defaultTimeout, c.AllowPrivateNetworks)
}

func (c *Client) pageHTTPClient() *http.Client {
	base := c.http()
	client := *base
	originalRedirect := base.CheckRedirect
	client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) >= 5 {
			return errors.New("bilibili: too many redirects")
		}
		if !safeclient.AllowedURL(req.URL.String(), c.pageDomains(), c.AllowPrivateNetworks) {
			return errors.New("bilibili: blocked redirect host")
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
	return defaultPageDomains
}

func (c *Client) apiDomains() []string {
	if len(c.AllowedAPIDomains) > 0 {
		return c.AllowedAPIDomains
	}
	return defaultAPIDomains
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func hasHTTPScheme(value string) bool {
	lower := strings.ToLower(strings.TrimSpace(value))
	return strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://")
}

func extractBVID(rawURL string) string {
	return bvidRE.FindString(rawURL)
}

func selectPage(pageURL string, pages []pageData) (pageData, error) {
	if len(pages) == 0 {
		return pageData{}, errors.New("bilibili: cid is required")
	}
	pageNumber := 1
	parsed, err := url.Parse(pageURL)
	if err == nil {
		if p, parseErr := strconv.Atoi(parsed.Query().Get("p")); parseErr == nil && p > 0 {
			pageNumber = p
		}
	}
	for _, page := range pages {
		if page.Page == pageNumber && page.CID > 0 {
			return page, nil
		}
	}
	for _, page := range pages {
		if page.CID > 0 {
			return page, nil
		}
	}
	return pageData{}, errors.New("bilibili: cid is required")
}

func canonicalVideoURL(bvid, pageURL string) string {
	base := "https://www.bilibili.com/video/" + bvid + "/"
	parsed, err := url.Parse(pageURL)
	if err != nil {
		return base
	}
	page, err := strconv.Atoi(parsed.Query().Get("p"))
	if err != nil || page <= 1 {
		return base
	}
	return base + "?p=" + strconv.Itoa(page)
}

func filename(videoID, title string) string {
	name := strings.TrimSpace(title)
	if name == "" {
		name = videoID
	}
	replacer := strings.NewReplacer("/", "_", "\\", "_", ":", "_", "*", "_", "?", "_", "\"", "_", "<", "_", ">", "_", "|", "_")
	name = replacer.Replace(name)
	if len([]rune(name)) > 80 {
		name = string([]rune(name)[:80])
	}
	return name + ".mp4"
}

func setHeaders(req *http.Request, referer string) {
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", "*/*")
	if strings.TrimSpace(referer) != "" {
		req.Header.Set("Referer", referer)
	}
}

type viewResp struct {
	Code    int      `json:"code"`
	Message string   `json:"message"`
	Data    viewData `json:"data"`
}

type viewData struct {
	BVID     string     `json:"bvid"`
	AID      int64      `json:"aid"`
	Title    string     `json:"title"`
	Desc     string     `json:"desc"`
	Duration int        `json:"duration"`
	Pic      string     `json:"pic"`
	Pubdate  int64      `json:"pubdate"`
	Owner    ownerData  `json:"owner"`
	Stat     statData   `json:"stat"`
	Pages    []pageData `json:"pages"`
}

type ownerData struct {
	Mid  int64  `json:"mid"`
	Name string `json:"name"`
	Face string `json:"face"`
}

type statData struct {
	View     *int64 `json:"view"`
	Like     *int64 `json:"like"`
	Reply    *int64 `json:"reply"`
	Share    *int64 `json:"share"`
	Favorite *int64 `json:"favorite"`
	Coin     *int64 `json:"coin"`
	Danmaku  *int64 `json:"danmaku"`
}

type pageData struct {
	CID      int64 `json:"cid"`
	Page     int   `json:"page"`
	Duration int   `json:"duration"`
}

type playResp struct {
	Code    int      `json:"code"`
	Message string   `json:"message"`
	Data    playData `json:"data"`
}

type playData struct {
	Quality int        `json:"quality"`
	Durl    []durlData `json:"durl"`
}

type durlData struct {
	URL       string   `json:"url"`
	BackupURL []string `json:"backup_url"`
	Size      int64    `json:"size"`
}
