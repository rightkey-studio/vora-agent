package tiktok

import (
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

// ErrDataNotFound 表示页面没有 SSR 数据（常见于风控验证页），可以尝试浏览器路径。
var ErrDataNotFound = errors.New("tiktok: page data not found")

// ErrContentUnavailable 表示平台明确返回作品不可见（私密、删除、地区或年龄限制等）。
var ErrContentUnavailable = errors.New("tiktok: content unavailable")

// ErrAgeRestricted 表示作品被平台标记为成人/敏感内容（isContentClassified）。
// TikTok 只向已登录且通过年龄验证的账号提供这类作品的视频地址，未登录访问时页面里的 video 为空。
var ErrAgeRestricted = fmt.Errorf("%w: 该作品被 TikTok 标记为成人或敏感内容（年龄限制），TikTok 只向已登录并通过年龄验证的账号提供视频，未登录无法解析", ErrContentUnavailable)

// UnavailableError 携带平台状态码，方便定位原因。
type UnavailableError struct {
	StatusCode int
	StatusMsg  string
}

func (e *UnavailableError) Error() string {
	reason := "unavailable"
	switch e.StatusCode {
	case 10204:
		reason = "not found or private"
	case 10216, 10222:
		reason = "private"
	case 10101, 10102:
		reason = "restricted"
	}
	return fmt.Sprintf("tiktok: content %s (status %d)", reason, e.StatusCode)
}

func (e *UnavailableError) Unwrap() error { return ErrContentUnavailable }

var universalDataRE = regexp.MustCompile(`(?s)<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.*?)</script>`)

// Item 是从 TikTok 页面抽取的作品元数据与候选媒体。
type Item struct {
	ID              string
	Desc            string
	CreateTime      time.Time
	AuthorID        string
	AuthorUniqueID  string
	AuthorNickname  string
	AuthorAvatarURL string
	DurationMS      int64
	Width           int
	Height          int
	CoverURLs       []string
	Videos          []VideoCandidate
	Images          []Image
	Topics          []string
	Mentions        []string
	Metrics         *Metrics
}

// Metrics 保存平台确实返回的计数。
type Metrics struct {
	PlayCount    *int64
	LikeCount    *int64
	CommentCount *int64
	ShareCount   *int64
	CollectCount *int64
}

// VideoCandidate 是一个清晰度档位，Mirrors 为同一文件的多个镜像地址。
type VideoCandidate struct {
	FormatID    string
	Quality     string
	Codec       string
	Width       int
	Height      int
	BitrateBPS  int64
	SizeBytes   int64
	Watermarked bool
	Mirrors     []string
}

// Image 是图文作品中的一张图，Mirrors 为同一图片的多个镜像地址。
type Image struct {
	Width   int
	Height  int
	Mirrors []string
}

type universalData struct {
	DefaultScope struct {
		VideoDetail *struct {
			StatusCode int    `json:"statusCode"`
			StatusMsg  string `json:"statusMsg"`
			ItemInfo   struct {
				ItemStruct *rawItem `json:"itemStruct"`
			} `json:"itemInfo"`
		} `json:"webapp.video-detail"`
	} `json:"__DEFAULT_SCOPE__"`
}

type rawItem struct {
	ID         string       `json:"id"`
	Desc       string       `json:"desc"`
	CreateTime flexInt      `json:"createTime"`
	Video      rawVideo     `json:"video"`
	Author     rawAuthor    `json:"author"`
	Stats      rawStats     `json:"stats"`
	StatsV2    rawStats     `json:"statsV2"`
	TextExtra  []rawText    `json:"textExtra"`
	ImagePost  *rawImgPost  `json:"imagePost"`
	Contents   []rawContent `json:"contents"`
	// IsContentClassified 为 true 表示作品被标记为成人/敏感内容。
	IsContentClassified bool `json:"isContentClassified"`
}

type rawContent struct {
	TextExtra []rawText `json:"textExtra"`
}

type rawAuthor struct {
	ID           string `json:"id"`
	UniqueID     string `json:"uniqueId"`
	Nickname     string `json:"nickname"`
	AvatarLarger string `json:"avatarLarger"`
	AvatarMedium string `json:"avatarMedium"`
	AvatarThumb  string `json:"avatarThumb"`
}

type rawStats struct {
	PlayCount    *flexInt `json:"playCount"`
	DiggCount    *flexInt `json:"diggCount"`
	CommentCount *flexInt `json:"commentCount"`
	ShareCount   *flexInt `json:"shareCount"`
	CollectCount *flexInt `json:"collectCount"`
}

type rawText struct {
	HashtagName  string `json:"hashtagName"`
	UserUniqueID string `json:"userUniqueId"`
}

type rawVideo struct {
	Width        flexInt      `json:"width"`
	Height       flexInt      `json:"height"`
	Duration     flexInt      `json:"duration"`
	PlayAddr     string       `json:"playAddr"`
	DownloadAddr string       `json:"downloadAddr"`
	Cover        string       `json:"cover"`
	OriginCover  string       `json:"originCover"`
	CodecType    string       `json:"codecType"`
	Definition   string       `json:"definition"`
	Bitrate      flexInt      `json:"bitrate"`
	Size         flexInt      `json:"size"`
	BitrateInfo  []rawBitrate `json:"bitrateInfo"`
}

type rawBitrate struct {
	GearName  string  `json:"GearName"`
	Bitrate   flexInt `json:"Bitrate"`
	CodecType string  `json:"CodecType"`
	PlayAddr  struct {
		Width    flexInt  `json:"Width"`
		Height   flexInt  `json:"Height"`
		DataSize flexInt  `json:"DataSize"`
		URLList  []string `json:"UrlList"`
	} `json:"PlayAddr"`
}

type rawImgPost struct {
	Images []struct {
		ImageURL struct {
			URLList []string `json:"urlList"`
		} `json:"imageURL"`
		ImageWidth  flexInt `json:"imageWidth"`
		ImageHeight flexInt `json:"imageHeight"`
	} `json:"images"`
}

// flexInt 兼容 TikTok 同一字段时而数字、时而字符串的情况。
type flexInt int64

func (f *flexInt) UnmarshalJSON(b []byte) error {
	s := strings.Trim(strings.TrimSpace(string(b)), `"`)
	if s == "" || s == "null" {
		*f = 0
		return nil
	}
	if n, err := strconv.ParseInt(s, 10, 64); err == nil {
		*f = flexInt(n)
		return nil
	}
	if v, err := strconv.ParseFloat(s, 64); err == nil {
		*f = flexInt(v)
	}
	return nil
}

// ExtractItem 从作品页 HTML 中抽取指定作品。
func ExtractItem(html, expectedID string) (Item, error) {
	m := universalDataRE.FindStringSubmatch(html)
	if len(m) != 2 {
		return Item{}, ErrDataNotFound
	}
	return ExtractItemFromJSON(m[1], expectedID)
}

// ExtractItemFromJSON 解析 __UNIVERSAL_DATA_FOR_REHYDRATION__ 的 JSON 内容。
func ExtractItemFromJSON(payload, expectedID string) (Item, error) {
	var data universalData
	if err := json.Unmarshal([]byte(payload), &data); err != nil {
		return Item{}, errors.New("tiktok: page data invalid")
	}
	detail := data.DefaultScope.VideoDetail
	if detail == nil {
		return Item{}, ErrDataNotFound
	}
	if detail.StatusCode != 0 {
		return Item{}, &UnavailableError{StatusCode: detail.StatusCode, StatusMsg: detail.StatusMsg}
	}
	raw := detail.ItemInfo.ItemStruct
	if raw == nil || strings.TrimSpace(raw.ID) == "" {
		return Item{}, ErrDataNotFound
	}
	if expectedID != "" && strings.TrimSpace(raw.ID) != expectedID {
		return Item{}, errors.New("tiktok: page item identity mismatch")
	}
	item := itemFromRaw(*raw)
	if len(item.Videos) == 0 && len(item.Images) == 0 {
		if raw.IsContentClassified {
			return Item{}, ErrAgeRestricted
		}
		// 页面有作品但没有媒体地址，按数据缺失处理，允许浏览器路径重试。
		return Item{}, ErrDataNotFound
	}
	return item, nil
}

func itemFromRaw(raw rawItem) Item {
	item := Item{
		ID:              strings.TrimSpace(raw.ID),
		Desc:            strings.TrimSpace(raw.Desc),
		AuthorID:        strings.TrimSpace(raw.Author.ID),
		AuthorUniqueID:  strings.TrimSpace(raw.Author.UniqueID),
		AuthorNickname:  strings.TrimSpace(raw.Author.Nickname),
		AuthorAvatarURL: firstNonEmpty(raw.Author.AvatarLarger, raw.Author.AvatarMedium, raw.Author.AvatarThumb),
		DurationMS:      int64(raw.Video.Duration) * 1000,
		Width:           int(raw.Video.Width),
		Height:          int(raw.Video.Height),
		CoverURLs:       nonEmpty(raw.Video.OriginCover, raw.Video.Cover),
	}
	if raw.CreateTime > 0 {
		item.CreateTime = time.Unix(int64(raw.CreateTime), 0)
	}
	if raw.ImagePost != nil {
		for _, img := range raw.ImagePost.Images {
			mirrors := nonEmpty(img.ImageURL.URLList...)
			if len(mirrors) == 0 {
				continue
			}
			item.Images = append(item.Images, Image{Width: int(img.ImageWidth), Height: int(img.ImageHeight), Mirrors: mirrors})
		}
	}
	if len(item.Images) == 0 {
		item.Videos = videoCandidates(raw.Video)
	}
	texts := append([]rawText(nil), raw.TextExtra...)
	for _, c := range raw.Contents {
		texts = append(texts, c.TextExtra...)
	}
	for _, t := range texts {
		if v := strings.TrimSpace(t.HashtagName); v != "" {
			item.Topics = appendUnique(item.Topics, v)
		}
		if v := strings.TrimSpace(t.UserUniqueID); v != "" {
			item.Mentions = appendUnique(item.Mentions, v)
		}
	}
	item.Metrics = metricsFrom(raw.StatsV2, raw.Stats)
	return item
}

// videoCandidates 排序：无水印档位按分辨率从高到低（同分辨率 H.264 优先、再按码率），带水印的下载地址放最后。
// 第一个可用档位成为默认版本，因此默认下载的是平台提供的最高清晰度。
// 网页播放地址 playAddr 通常与某个档位是同一个文件（同编码、同大小），此时只保留一份。
func videoCandidates(v rawVideo) []VideoCandidate {
	gears := make([]VideoCandidate, 0, len(v.BitrateInfo)+1)
	for _, g := range v.BitrateInfo {
		gears = append(gears, VideoCandidate{
			FormatID: "gear_" + safeToken(g.GearName), Codec: normalizeCodec(g.CodecType),
			Width: int(g.PlayAddr.Width), Height: int(g.PlayAddr.Height), BitrateBPS: int64(g.Bitrate),
			SizeBytes: int64(g.PlayAddr.DataSize), Mirrors: g.PlayAddr.URLList,
		})
	}
	play := VideoCandidate{
		FormatID: "play", Codec: normalizeCodec(v.CodecType), Width: int(v.Width), Height: int(v.Height),
		BitrateBPS: int64(v.Bitrate), SizeBytes: int64(v.Size), Mirrors: []string{v.PlayAddr},
	}
	duplicate := false
	for i, g := range gears {
		if play.SizeBytes > 0 && g.SizeBytes == play.SizeBytes && g.Codec == play.Codec {
			// 同一文件：把网页播放地址作为该档位的首选镜像。
			gears[i].Mirrors = append([]string{v.PlayAddr}, g.Mirrors...)
			duplicate = true
			break
		}
	}
	if !duplicate {
		gears = append(gears, play)
	}
	sort.SliceStable(gears, func(i, j int) bool {
		si, sj := shortSide(gears[i]), shortSide(gears[j])
		if si != sj {
			return si > sj
		}
		hi, hj := gears[i].Codec == "h264", gears[j].Codec == "h264"
		if hi != hj {
			return hi
		}
		return gears[i].BitrateBPS > gears[j].BitrateBPS
	})
	out := make([]VideoCandidate, 0, len(gears)+1)
	seen := make(map[string]struct{})
	add := func(c VideoCandidate) {
		mirrors := make([]string, 0, len(c.Mirrors))
		for _, u := range c.Mirrors {
			u = strings.TrimSpace(u)
			if u == "" {
				continue
			}
			if _, ok := seen[u]; ok {
				continue
			}
			seen[u] = struct{}{}
			mirrors = append(mirrors, u)
		}
		if len(mirrors) == 0 {
			return
		}
		c.Mirrors = mirrors
		if c.Quality == "" {
			if s := shortSide(c); s > 0 {
				c.Quality = strconv.Itoa(s) + "p"
			}
		}
		out = append(out, c)
	}
	for _, g := range gears {
		add(g)
	}
	add(VideoCandidate{
		FormatID: "download", Quality: "WATERMARKED", Codec: normalizeCodec(v.CodecType),
		Width: int(v.Width), Height: int(v.Height), Watermarked: true, Mirrors: []string{v.DownloadAddr},
	})
	return out
}

func shortSide(c VideoCandidate) int {
	if c.Width > 0 && c.Height > 0 && c.Width < c.Height {
		return c.Width
	}
	return c.Height
}

func metricsFrom(primary, fallback rawStats) *Metrics {
	pick := func(a, b *flexInt) *int64 {
		for _, v := range []*flexInt{a, b} {
			if v != nil && *v >= 0 {
				n := int64(*v)
				return &n
			}
		}
		return nil
	}
	m := &Metrics{
		PlayCount:    pick(primary.PlayCount, fallback.PlayCount),
		LikeCount:    pick(primary.DiggCount, fallback.DiggCount),
		CommentCount: pick(primary.CommentCount, fallback.CommentCount),
		ShareCount:   pick(primary.ShareCount, fallback.ShareCount),
		CollectCount: pick(primary.CollectCount, fallback.CollectCount),
	}
	if m.PlayCount == nil && m.LikeCount == nil && m.CommentCount == nil && m.ShareCount == nil && m.CollectCount == nil {
		return nil
	}
	return m
}

func normalizeCodec(v string) string {
	v = strings.ToLower(strings.TrimSpace(v))
	switch {
	case strings.Contains(v, "265"), strings.Contains(v, "hevc"), strings.Contains(v, "hvc"):
		return "h265"
	case strings.Contains(v, "264"), strings.Contains(v, "avc"):
		return "h264"
	case strings.Contains(v, "bytevc1"):
		return "h265"
	}
	return v
}

var unsafeTokenRE = regexp.MustCompile(`[^A-Za-z0-9_]+`)

func safeToken(v string) string {
	v = unsafeTokenRE.ReplaceAllString(strings.TrimSpace(v), "_")
	if v == "" {
		return "unknown"
	}
	if len(v) > 32 {
		v = v[:32]
	}
	return v
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if s := strings.TrimSpace(v); s != "" {
			return s
		}
	}
	return ""
}

func nonEmpty(values ...string) []string {
	out := make([]string, 0, len(values))
	for _, v := range values {
		if s := strings.TrimSpace(v); s != "" {
			out = appendUnique(out, s)
		}
	}
	return out
}

func appendUnique(list []string, v string) []string {
	for _, x := range list {
		if x == v {
			return list
		}
	}
	return append(list, v)
}
