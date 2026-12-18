package douyin

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

// ErrRouterDataNotFound 表示 Douyin 页面没有提供 window._ROUTER_DATA。
var ErrRouterDataNotFound = errors.New("douyin: router data not found")

// ErrContentUnavailable 表示平台对当前请求来源过滤了作品详情，或网页播放路径未提供目标作品。
var ErrContentUnavailable = errors.New("douyin: content unavailable")

var filterReasonRE = regexp.MustCompile(`^[A-Za-z0-9_.-]{1,64}$`)

// FilteredError 携带平台返回的过滤原因；原因只保留低基数安全字符，供日志定位。
type FilteredError struct {
	Source string
	Reason string
}

func (e *FilteredError) Error() string {
	reason := strings.TrimSpace(e.Reason)
	if !filterReasonRE.MatchString(reason) {
		reason = "unknown"
	}
	return fmt.Sprintf("douyin: %s filtered (%s)", e.Source, reason)
}

func (e *FilteredError) Unwrap() error { return ErrContentUnavailable }

var routerDataRE = regexp.MustCompile(`(?s)window\._ROUTER_DATA\s*=\s*(\{.*?\})</script>`)

// Item 是 Douyin adapter 抽出的平台内容元数据和候选媒体 URL。
type Item struct {
	ID                string
	Title             string
	Body              string
	Author            string
	AuthorID          string
	AuthorAvatarURL   string
	AuthorProfileURL  string
	CreateTime        time.Time
	DurationMS        int64
	Width             int
	Height            int
	FPS               float64
	CoverURL          string
	PlayURLList       []string
	PlayURLCandidates []PlayURL
	VideoURLVariants  []PlayURL
	Images            []Image
	Topics            []string
	Mentions          []string
	Metrics           *ItemMetrics
	AwemeType         int
}

// ItemMetrics 保存平台返回且确实存在的互动计数。
type ItemMetrics struct {
	LikeCount    *int64
	CommentCount *int64
	ShareCount   *int64
	CollectCount *int64
}

// Image 是一个保持平台顺序的图集原图，MotionCandidates 仅用于 Live Photo 动图。
type Image struct {
	ID               string
	SyntheticID      bool
	Width            int
	Height           int
	IsLivePhoto      bool
	MotionDurationMS int64
	MotionWidth      int
	MotionHeight     int
	MotionFPS        float64
	URLVariants      []ImageURLVariant
	MotionCandidates []PlayURL
}

// ImageURLVariant 是图集原图的一条镜像候选。
type ImageURLVariant struct {
	FormatID    string
	Source      string
	Quality     string
	URL         string
	Watermarked *bool
}

// PlayURL 表示一个候选播放地址及其已知的水印状态。
type PlayURL struct {
	FormatID      string
	BaseFormatID  string
	Source        string
	Quality       string
	URL           string
	IsWatermarked bool
	Watermarked   *bool
	Lossy         *bool
	Codec         string
	Width         int
	Height        int
	FPS           float64
	BitrateBPS    int64
	FileSizeBytes int64
}

type routerData struct {
	LoaderData map[string]loaderEntry `json:"loaderData"`
}

type loaderEntry struct {
	VideoInfoRes videoInfoRes `json:"videoInfoRes"`
}

type videoInfoRes struct {
	ItemList []rawItem `json:"item_list"`
}

type rawItem struct {
	ID            string           `json:"aweme_id"`
	ItemTitle     string           `json:"item_title"`
	Description   string           `json:"desc"`
	CreateTime    int64            `json:"create_time"`
	AwemeType     int              `json:"aweme_type"`
	Author        rawAuthor        `json:"author"`
	Statistics    rawStatistics    `json:"statistics"`
	TextExtra     []rawTextExtra   `json:"text_extra"`
	Video         rawVideo         `json:"video"`
	Images        []rawImage       `json:"images"`
	ImageList     []rawImage       `json:"image_list"`
	ImagePostInfo rawImagePostInfo `json:"image_post_info"`
}

type rawAuthor struct {
	UID         string      `json:"uid"`
	SecUID      string      `json:"sec_uid"`
	Nickname    string      `json:"nickname"`
	AvatarThumb rawPlayAddr `json:"avatar_thumb"`
}

type rawStatistics struct {
	LikeCount    *int64 `json:"digg_count"`
	CommentCount *int64 `json:"comment_count"`
	ShareCount   *int64 `json:"share_count"`
	CollectCount *int64 `json:"collect_count"`
}

type rawTextExtra struct {
	HashtagName  string `json:"hashtag_name"`
	SecUID       string `json:"sec_uid"`
	UserUniqueID string `json:"user_unique_id"`
}

type rawImagePostInfo struct {
	Images    []rawImage `json:"images"`
	ImageList []rawImage `json:"image_list"`
}

type rawImage struct {
	URI                          string      `json:"uri"`
	Width                        int         `json:"width"`
	Height                       int         `json:"height"`
	IsLivePhoto                  boolish     `json:"is_live_photo"`
	WatermarkFreeDownloadURLList rawURLSet   `json:"watermark_free_download_url_list"`
	OriginImage                  rawPlayAddr `json:"origin_image"`
	DisplayImage                 rawPlayAddr `json:"display_image"`
	URLList                      []string    `json:"url_list"`
	DownloadURL                  rawURLSet   `json:"download_url"`
	DownloadURLList              rawURLSet   `json:"download_url_list"`
	DownloadAddr                 rawPlayAddr `json:"download_addr"`
	OwnerWatermarkImage          rawPlayAddr `json:"owner_watermark_image"`
	Video                        rawVideo    `json:"video"`
	VideoPlayAddr                rawPlayAddr `json:"video_play_addr"`
	VideoDownloadAddr            rawPlayAddr `json:"video_download_addr"`
}

type boolish bool

func (b *boolish) UnmarshalJSON(payload []byte) error {
	switch strings.TrimSpace(string(payload)) {
	case "true", "1", `"1"`, `"true"`:
		*b = true
	default:
		*b = false
	}
	return nil
}

type rawURLSet struct {
	URLs []string
}

func (s *rawURLSet) UnmarshalJSON(payload []byte) error {
	var list []string
	if err := json.Unmarshal(payload, &list); err == nil {
		s.URLs = list
		return nil
	}
	var value string
	if err := json.Unmarshal(payload, &value); err == nil {
		s.URLs = []string{value}
		return nil
	}
	var object struct {
		URL     string   `json:"url"`
		URLList []string `json:"url_list"`
	}
	if err := json.Unmarshal(payload, &object); err != nil {
		return nil
	}
	s.URLs = append(object.URLList, object.URL)
	return nil
}

type rawVideo struct {
	Duration     int64        `json:"duration"`
	Width        int          `json:"width"`
	Height       int          `json:"height"`
	FPS          float64      `json:"fps"`
	FPSUpper     float64      `json:"FPS"`
	Cover        rawPlayAddr  `json:"cover"`
	OriginCover  rawPlayAddr  `json:"origin_cover"`
	DynamicCover rawPlayAddr  `json:"dynamic_cover"`
	PlayAddr     rawPlayAddr  `json:"play_addr"`
	PlayAddrH264 rawPlayAddr  `json:"play_addr_h264"`
	PlayAddrH265 rawPlayAddr  `json:"play_addr_h265"`
	PlayAddr265  rawPlayAddr  `json:"play_addr_265"`
	PlayAddr256  rawPlayAddr  `json:"play_addr_256"`
	PlayAddrLow  rawPlayAddr  `json:"play_addr_lowbr"`
	DownloadAddr rawPlayAddr  `json:"download_addr"`
	BitRate      []rawBitRate `json:"bit_rate"`
}

type rawPlayAddr struct {
	URLList  []string `json:"url_list"`
	Width    int      `json:"width"`
	Height   int      `json:"height"`
	DataSize int64    `json:"data_size"`
}

type rawBitRate struct {
	PlayAddr rawPlayAddr `json:"play_addr"`
	BitRate  int64       `json:"bit_rate"`
	GearName string      `json:"gear_name"`
	IsH265   int         `json:"is_h265"`
	FPS      float64     `json:"fps"`
	FPSUpper float64     `json:"FPS"`
}

type appDetailData struct {
	StatusCode   int             `json:"status_code"`
	AwemeDetail  rawItem         `json:"aweme_detail"`
	FilterDetail rawFilterDetail `json:"filter_detail"`
}

type rawFilterDetail struct {
	AwemeID      string `json:"aweme_id"`
	FilterReason string `json:"filter_reason"`
}

// ExtractItem 从 Douyin Web 页面 HTML 中确定性地抽取第一个内容 item。
func ExtractItem(html string) (Item, error) {
	return ExtractItemForID(html, "")
}

// ExtractItemForID 从 router data 中抽取指定内容，避免依赖 loaderData map 遍历顺序。
func ExtractItemForID(html, expectedID string) (Item, error) {
	match := routerDataRE.FindStringSubmatch(html)
	if len(match) != 2 {
		return Item{}, ErrRouterDataNotFound
	}
	var data routerData
	if err := json.Unmarshal([]byte(match[1]), &data); err != nil {
		return Item{}, errors.New("douyin: router data invalid")
	}
	keys := make([]string, 0, len(data.LoaderData))
	for key := range data.LoaderData {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	for _, key := range keys {
		for _, raw := range data.LoaderData[key].VideoInfoRes.ItemList {
			if raw.ID == "" || (expectedID != "" && raw.ID != expectedID) {
				continue
			}
			return itemFromRaw(raw, nil), nil
		}
	}
	return Item{}, errors.New("douyin: content item not found")
}

// ExtractAppDetailItem 从 Douyin app detail JSON 中抽取视频 item 和无水印候选。
func ExtractAppDetailItem(body string) (Item, error) {
	var data appDetailData
	if err := json.Unmarshal([]byte(body), &data); err != nil {
		return Item{}, errors.New("douyin: app detail invalid")
	}
	if data.StatusCode != 0 {
		return Item{}, errors.New("douyin: app detail unavailable")
	}
	if data.AwemeDetail.ID == "" {
		if data.FilterDetail.AwemeID != "" || data.FilterDetail.FilterReason != "" {
			return Item{}, &FilteredError{Source: "app detail", Reason: data.FilterDetail.FilterReason}
		}
		return Item{}, errors.New("douyin: app detail content item not found")
	}
	return itemFromRaw(data.AwemeDetail, appPlayCandidates(data.AwemeDetail.Video)), nil
}

// ExtractWebDetailItem 从网页播放器加载的 web detail JSON 中抽取指定作品，候选与页面 router data 路径一致。
func ExtractWebDetailItem(body, expectedID string) (Item, error) {
	var data appDetailData
	if err := json.Unmarshal([]byte(body), &data); err != nil {
		return Item{}, errors.New("douyin: web detail invalid")
	}
	if data.StatusCode != 0 {
		return Item{}, errors.New("douyin: web detail unavailable")
	}
	if data.AwemeDetail.ID == "" {
		if data.FilterDetail.AwemeID == expectedID {
			return Item{}, &FilteredError{Source: "web detail", Reason: data.FilterDetail.FilterReason}
		}
		return Item{}, errors.New("douyin: web detail content item not found")
	}
	if strings.TrimSpace(data.AwemeDetail.ID) != expectedID {
		return Item{}, errors.New("douyin: web detail identity mismatch")
	}
	return itemFromRaw(data.AwemeDetail, nil), nil
}

// PlayURLs 按优先级返回既有视频解析链路的候选播放地址。
func PlayURLs(item Item) []PlayURL {
	candidates := make([]PlayURL, 0, len(item.PlayURLList)*2)
	seen := make(map[string]struct{})
	sources := item.PlayURLCandidates
	if len(sources) == 0 {
		sources = item.VideoURLVariants
	}
	appendSources := func(watermarkedOnly bool) {
		for _, candidate := range sources {
			candidate.URL = cleanPlayURL(candidate.URL)
			if candidate.URL == "" || candidate.IsWatermarked != watermarkedOnly {
				continue
			}
			if _, ok := seen[candidate.URL]; ok {
				continue
			}
			seen[candidate.URL] = struct{}{}
			candidates = append(candidates, candidate)
		}
	}
	appendSources(false)
	derivedURLs := make([]string, 0, len(item.PlayURLList))
	for _, rawURL := range item.PlayURLList {
		cleaned := cleanPlayURL(rawURL)
		if !strings.Contains(cleaned, "/playwm/") {
			continue
		}
		derivedURLs = append(derivedURLs, strings.ReplaceAll(cleaned, "/playwm/", "/play/"))
	}
	watermarkFree := false
	for _, candidate := range playURLs("play_derived", derivedURLs, &watermarkFree) {
		if _, ok := seen[candidate.URL]; ok {
			continue
		}
		seen[candidate.URL] = struct{}{}
		candidates = append(candidates, candidate)
	}
	appendSources(true)
	watermarked := true
	for _, candidate := range playURLs("playwm", item.PlayURLList, &watermarked) {
		if _, ok := seen[candidate.URL]; ok {
			continue
		}
		seen[candidate.URL] = struct{}{}
		candidates = append(candidates, candidate)
	}
	return candidates
}

func itemFromRaw(raw rawItem, candidates []PlayURL) Item {
	title := strings.TrimSpace(raw.ItemTitle)
	if title == "" {
		title = strings.TrimSpace(raw.Description)
	}
	authorID := strings.TrimSpace(raw.Author.UID)
	if authorID == "" {
		authorID = strings.TrimSpace(raw.Author.SecUID)
	}
	profileURL := ""
	if secUID := strings.TrimSpace(raw.Author.SecUID); secUID != "" {
		profileURL = "https://www.douyin.com/user/" + secUID
	}
	item := Item{
		ID:                strings.TrimSpace(raw.ID),
		Title:             title,
		Body:              strings.TrimSpace(raw.Description),
		Author:            strings.TrimSpace(raw.Author.Nickname),
		AuthorID:          authorID,
		AuthorAvatarURL:   firstCleanURL(raw.Author.AvatarThumb.URLList),
		AuthorProfileURL:  profileURL,
		CreateTime:        unixTime(raw.CreateTime),
		DurationMS:        raw.Video.Duration,
		Width:             raw.Video.Width,
		Height:            raw.Video.Height,
		FPS:               videoFPS(raw.Video),
		CoverURL:          coverURL(raw.Video),
		PlayURLList:       append([]string(nil), raw.Video.PlayAddr.URLList...),
		PlayURLCandidates: candidates,
		VideoURLVariants:  canonicalRawVideoCandidates(raw.Video, candidates),
		Images:            imagesFromRaw(raw),
		AwemeType:         raw.AwemeType,
	}
	item.Topics, item.Mentions = textEntities(raw.TextExtra)
	if raw.Statistics.LikeCount != nil || raw.Statistics.CommentCount != nil || raw.Statistics.ShareCount != nil || raw.Statistics.CollectCount != nil {
		item.Metrics = &ItemMetrics{
			LikeCount: raw.Statistics.LikeCount, CommentCount: raw.Statistics.CommentCount,
			ShareCount: raw.Statistics.ShareCount, CollectCount: raw.Statistics.CollectCount,
		}
	}
	return item
}

func unixTime(value int64) time.Time {
	if value <= 0 {
		return time.Time{}
	}
	return time.Unix(value, 0)
}

func imagesFromRaw(raw rawItem) []Image {
	rawImages := raw.ImagePostInfo.Images
	if len(rawImages) == 0 {
		rawImages = raw.ImagePostInfo.ImageList
	}
	if len(rawImages) == 0 {
		rawImages = raw.Images
	}
	if len(rawImages) == 0 {
		rawImages = raw.ImageList
	}
	images := make([]Image, 0, len(rawImages))
	for index, source := range rawImages {
		motion := webVideoCandidates(source.Video)
		motion = appendUniquePlayURLs(motion, playURLs("image_video_play", source.VideoPlayAddr.URLList, nil)...)
		motion = appendUniquePlayURLs(motion, playURLs("image_video_download", source.VideoDownloadAddr.URLList, nil)...)
		imageID := strings.TrimSpace(source.URI)
		syntheticID := false
		if imageID == "" {
			imageID = "image-" + strconv.Itoa(index+1)
			syntheticID = true
		}
		images = append(images, Image{
			ID:               imageID,
			SyntheticID:      syntheticID,
			Width:            source.Width,
			Height:           source.Height,
			IsLivePhoto:      bool(source.IsLivePhoto) || len(motion) > 0,
			MotionDurationMS: source.Video.Duration,
			MotionWidth:      source.Video.Width,
			MotionHeight:     source.Video.Height,
			MotionFPS:        videoFPS(source.Video),
			URLVariants:      imageURLVariants(source),
			MotionCandidates: motion,
		})
	}
	return images
}

func imageURLVariants(source rawImage) []ImageURLVariant {
	variants := make([]ImageURLVariant, 0)
	seen := make(map[string]struct{})
	add := func(formatID string, urls []string, watermarked *bool) {
		for _, mirror := range orderedMirrorURLs(urls) {
			if _, ok := seen[mirror.URL]; ok {
				continue
			}
			seen[mirror.URL] = struct{}{}
			variantFormatID := stableMirrorFormatID(formatID, mirror.SourceClass, mirror.Slot)
			quality := ""
			switch formatID {
			case "watermark_free_download":
				quality = "WATERMARK_FREE"
			case "origin_image":
				quality = "PLATFORM_ORIGIN"
			case "owner_watermark_image":
				quality = "WATERMARKED"
			}
			variants = append(variants, ImageURLVariant{FormatID: variantFormatID, Source: stableMirrorSource(formatID, mirror.SourceClass, mirror.Slot), Quality: quality, URL: mirror.URL, Watermarked: watermarked})
		}
	}
	watermarkFree := false
	watermarked := true
	add("watermark_free_download", source.WatermarkFreeDownloadURLList.URLs, &watermarkFree)
	add("origin_image", source.OriginImage.URLList, nil)
	add("display_image", source.DisplayImage.URLList, nil)
	add("image", source.URLList, nil)
	add("download_url", source.DownloadURL.URLs, nil)
	add("download_url_list", source.DownloadURLList.URLs, nil)
	add("download_addr", source.DownloadAddr.URLList, nil)
	add("owner_watermark_image", source.OwnerWatermarkImage.URLList, &watermarked)
	return variants
}

func textEntities(values []rawTextExtra) ([]string, []string) {
	var topics []string
	var mentions []string
	for _, value := range values {
		if topic := strings.TrimSpace(value.HashtagName); topic != "" {
			topics = appendUniqueString(topics, topic)
		}
		mention := strings.TrimSpace(value.UserUniqueID)
		if mention == "" {
			mention = strings.TrimSpace(value.SecUID)
		}
		if mention != "" {
			mentions = appendUniqueString(mentions, mention)
		}
	}
	return topics, mentions
}

func videoFPS(video rawVideo) float64 {
	if video.FPS > 0 {
		return video.FPS
	}
	if video.FPSUpper > 0 {
		return video.FPSUpper
	}
	for _, bitRate := range video.BitRate {
		if bitRate.FPS > 0 {
			return bitRate.FPS
		}
		if bitRate.FPSUpper > 0 {
			return bitRate.FPSUpper
		}
	}
	return 0
}

func coverURL(video rawVideo) string {
	for _, urls := range [][]string{video.OriginCover.URLList, video.Cover.URLList, video.DynamicCover.URLList} {
		if value := firstCleanURL(urls); value != "" {
			return value
		}
	}
	return ""
}

func webVideoCandidates(video rawVideo) []PlayURL {
	candidates := make([]PlayURL, 0)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("play", video.PlayAddr, nil, "", video)...)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("play_h264", video.PlayAddrH264, nil, "h264", video)...)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("play_h265", video.PlayAddrH265, nil, "h265", video)...)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("play_265", video.PlayAddr265, nil, "h265", video)...)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("play_256", video.PlayAddr256, nil, "", video)...)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("play_lowbr", video.PlayAddrLow, nil, "", video)...)
	candidates = appendUniquePlayURLs(candidates, bitRateCandidates("bit_rate", video.BitRate)...)
	return candidates
}

func canonicalRawVideoCandidates(video rawVideo, explicit []PlayURL) []PlayURL {
	if len(explicit) == 0 {
		return webVideoCandidates(video)
	}
	return appendUniquePlayURLs(append([]PlayURL(nil), explicit...), webVideoCandidates(video)...)
}

func appPlayCandidates(video rawVideo) []PlayURL {
	candidates := make([]PlayURL, 0)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("app_play_h264", video.PlayAddrH264, nil, "h264", video)...)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("app_play", video.PlayAddr, nil, "", video)...)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("app_play_lowbr", video.PlayAddrLow, nil, "", video)...)
	candidates = appendUniquePlayURLs(candidates, bitRateCandidates("app_bit_rate", video.BitRate)...)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("app_play_265", video.PlayAddr265, nil, "h265", video)...)
	candidates = appendUniquePlayURLs(candidates, playAddrURLs("app_play_h265", video.PlayAddrH265, nil, "h265", video)...)
	return candidates
}

func playAddrURLs(formatID string, addr rawPlayAddr, watermarked *bool, codec string, video rawVideo) []PlayURL {
	values := playURLs(formatID, addr.URLList, watermarked)
	width, height := addr.Width, addr.Height
	if width <= 0 {
		width = video.Width
	}
	if height <= 0 {
		height = video.Height
	}
	for index := range values {
		values[index].BaseFormatID = normalizeRenditionFormatID(formatID)
		values[index].Codec = codec
		values[index].Width = width
		values[index].Height = height
		values[index].FPS = videoFPS(video)
		values[index].FileSizeBytes = addr.DataSize
		if values[index].Quality == "" && height > 0 {
			values[index].Quality = strconv.Itoa(height) + "p"
		}
	}
	return values
}

func playURLs(formatID string, urls []string, watermarked *bool) []PlayURL {
	mirrors := orderedMirrorURLs(urls)
	out := make([]PlayURL, 0, len(mirrors))
	for _, mirror := range mirrors {
		candidateWatermarked := cloneBool(watermarked)
		if candidateWatermarked == nil {
			candidateWatermarked = explicitWatermarkFromURL(mirror.URL)
		}
		knownWatermarked := candidateWatermarked != nil && *candidateWatermarked
		if strings.Contains(mirror.URL, "/playwm/") {
			value := true
			candidateWatermarked = &value
			knownWatermarked = true
		}
		variantFormatID := stableMirrorFormatID(formatID, mirror.SourceClass, mirror.Slot)
		quality := ""
		if knownWatermarked {
			quality = "WATERMARKED"
		}
		out = append(out, PlayURL{
			FormatID:      variantFormatID,
			BaseFormatID:  formatID,
			Source:        stableMirrorSource(formatID, mirror.SourceClass, mirror.Slot),
			Quality:       quality,
			URL:           mirror.URL,
			IsWatermarked: knownWatermarked,
			Watermarked:   candidateWatermarked,
		})
	}
	return out
}

func bitRateCandidates(prefix string, bitRates []rawBitRate) []PlayURL {
	type candidateGroup struct {
		urls          []string
		quality       string
		lossy         *bool
		codec         string
		width         int
		height        int
		fps           float64
		bitrateBPS    int64
		fileSizeBytes int64
	}
	grouped := make(map[string]candidateGroup)
	for index, bitRate := range bitRates {
		formatID := bitRateFormatID(prefix, bitRate, index)
		group := grouped[formatID]
		group.urls = append(group.urls, bitRate.PlayAddr.URLList...)
		group.quality = bitRateQuality(bitRate)
		group.codec = "h264"
		if bitRate.IsH265 != 0 {
			group.codec = "h265"
		}
		group.width = bitRate.PlayAddr.Width
		group.height = bitRate.PlayAddr.Height
		group.fps = bitRate.FPS
		if group.fps <= 0 {
			group.fps = bitRate.FPSUpper
		}
		group.bitrateBPS = bitRate.BitRate
		group.fileSizeBytes = bitRate.PlayAddr.DataSize
		if douyinCodecForBaseFormatID(formatID) != "" {
			lossy := true
			group.lossy = &lossy
		}
		grouped[formatID] = group
	}
	formatIDs := make([]string, 0, len(grouped))
	for formatID := range grouped {
		formatIDs = append(formatIDs, formatID)
	}
	sort.Strings(formatIDs)
	var candidates []PlayURL
	for _, formatID := range formatIDs {
		group := grouped[formatID]
		values := playURLs(formatID, group.urls, nil)
		for index := range values {
			values[index].BaseFormatID = normalizeRenditionFormatID(formatID)
			values[index].Quality = group.quality
			values[index].Lossy = cloneBool(group.lossy)
			values[index].Codec = group.codec
			values[index].Width = group.width
			values[index].Height = group.height
			values[index].FPS = group.fps
			values[index].BitrateBPS = group.bitrateBPS
			values[index].FileSizeBytes = group.fileSizeBytes
		}
		candidates = appendUniquePlayURLs(candidates, values...)
	}
	return candidates
}

func normalizeRenditionFormatID(formatID string) string {
	return strings.TrimPrefix(strings.TrimSpace(formatID), "app_")
}

func bitRateQuality(bitRate rawBitRate) string {
	if gear := strings.TrimSpace(bitRate.GearName); gear != "" {
		return gear
	}
	if bitRate.BitRate > 0 {
		return "bitrate_" + strconv.FormatInt(bitRate.BitRate, 10)
	}
	return ""
}

func explicitWatermarkFromURL(rawURL string) *bool {
	parsed, err := url.Parse(cleanPlayURL(rawURL))
	if err != nil {
		return nil
	}
	values, ok := parsed.Query()["watermark"]
	if !ok || len(values) != 1 {
		return nil
	}
	switch strings.ToLower(strings.TrimSpace(values[0])) {
	case "0", "false":
		value := false
		return &value
	case "1", "true":
		value := true
		return &value
	default:
		return nil
	}
}

func bitRateFormatID(prefix string, bitRate rawBitRate, index int) string {
	codec := "h264"
	if bitRate.IsH265 != 0 {
		codec = "h265"
	}
	gear := strings.TrimSpace(bitRate.GearName)
	if gear == "" && bitRate.BitRate == 0 && bitRate.IsH265 == 0 {
		return fmt.Sprintf("%s_entry_%d", prefix, index)
	}
	gearID := "none"
	if gear != "" {
		gearID = stableHash(gear)[:12]
	}
	return fmt.Sprintf("%s_%s_%d_%s", prefix, codec, bitRate.BitRate, gearID)
}

func appendUniquePlayURLs(target []PlayURL, values ...PlayURL) []PlayURL {
	seen := make(map[string]struct{}, len(target)+len(values))
	for _, value := range target {
		seen[value.URL] = struct{}{}
	}
	for _, value := range values {
		if _, ok := seen[value.URL]; ok {
			continue
		}
		seen[value.URL] = struct{}{}
		target = append(target, value)
	}
	return target
}

func appendUniqueString(target []string, value string) []string {
	for _, existing := range target {
		if existing == value {
			return target
		}
	}
	return append(target, value)
}

func firstCleanURL(urls []string) string {
	for _, rawURL := range urls {
		if cleaned := cleanPlayURL(rawURL); cleaned != "" {
			return cleaned
		}
	}
	return ""
}

type orderedMirror struct {
	URL         string
	SourceClass string
	Slot        int
}

func orderedMirrorURLs(urls []string) []orderedMirror {
	seen := make(map[string]struct{}, len(urls))
	mirrors := make([]orderedMirror, 0, len(urls))
	for _, rawURL := range urls {
		cleaned := cleanPlayURL(rawURL)
		if cleaned == "" {
			continue
		}
		if _, ok := seen[cleaned]; ok {
			continue
		}
		seen[cleaned] = struct{}{}
		mirrors = append(mirrors, orderedMirror{URL: cleaned, SourceClass: mediaSourceClass(cleaned)})
	}
	sort.SliceStable(mirrors, func(i, j int) bool {
		if mirrors[i].SourceClass != mirrors[j].SourceClass {
			return mirrors[i].SourceClass < mirrors[j].SourceClass
		}
		return redactedMediaEndpoint(mirrors[i].URL) < redactedMediaEndpoint(mirrors[j].URL)
	})
	slots := make(map[string]int)
	for index := range mirrors {
		mirrors[index].Slot = slots[mirrors[index].SourceClass]
		slots[mirrors[index].SourceClass]++
	}
	return mirrors
}

func mediaSourceClass(rawURL string) string {
	parsed, err := url.Parse(cleanPlayURL(rawURL))
	if err != nil {
		return "unknown"
	}
	host := strings.TrimSuffix(strings.ToLower(parsed.Hostname()), ".")
	if host == "" {
		return "unknown"
	}
	return host
}

// redactedMediaEndpoint is used only to make source-local slot assignment
// deterministic. Query and fragment data never enter source, format, or IDs.
func redactedMediaEndpoint(rawURL string) string {
	parsed, err := url.Parse(cleanPlayURL(rawURL))
	if err != nil {
		return ""
	}
	parsed.User = nil
	parsed.Scheme = strings.ToLower(parsed.Scheme)
	parsed.Host = strings.ToLower(parsed.Host)
	parsed.RawQuery = ""
	parsed.ForceQuery = false
	parsed.Fragment = ""
	return parsed.String()
}

func stableMirrorFormatID(formatID, sourceClass string, slot int) string {
	base := safeComponent(formatID, "media", 14)
	return base + "_" + stableHash(formatID)[:8] + "_s" + mediaSourceToken(sourceClass) + "_m" + strconv.Itoa(slot)
}

func stableMirrorSource(formatID, sourceClass string, slot int) string {
	return "douyin_" + stableMirrorFormatID(formatID, sourceClass, slot)
}

func mediaSourceToken(sourceClass string) string {
	if strings.TrimSpace(sourceClass) == "" || sourceClass == "unknown" {
		return "unknown"
	}
	return stableHash(sourceClass)[:8]
}

func cleanPlayURL(rawURL string) string {
	return strings.TrimSpace(strings.ReplaceAll(rawURL, `\u002F`, "/"))
}
