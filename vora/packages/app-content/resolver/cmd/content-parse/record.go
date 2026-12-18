package main

import (
	"context"
	"errors"
	"fmt"
	"mime"
	"net"
	"net/url"
	"strings"
	"time"
	"unicode"

	"vora-agent/content-resolver/internal/adapter"
	"vora-agent/content-resolver/internal/adapter/douyin"
	"vora-agent/content-resolver/internal/adapter/tiktok"
	"vora-agent/content-resolver/internal/adapter/xiaohongshu"
	"vora-agent/content-resolver/internal/browser"
)

// Record states. A record is created parsing; reading the work moves it to saving (or failed), and saving the default
// file of every media ends it done, or partial when some file could not be saved.
const (
	stateParsing = "parsing"
	stateSaving  = "saving"
	stateDone    = "done"
	statePartial = "partial"
	stateFailed  = "failed"
)

// Record is what the client sees. Source addresses and cookies stay in stored and never leave the service.
type Record struct {
	ID        string    `json:"id"`
	Input     string    `json:"input"`
	Platform  string    `json:"platform"`
	State     string    `json:"state"`
	Problem   *Problem  `json:"problem,omitempty"`
	Content   *Content  `json:"content,omitempty"`
	Media     []Media   `json:"media"`
	CreatedAt time.Time `json:"createdAt"`
	UpdatedAt time.Time `json:"updatedAt"`
}

// Problem is a failure said in the user's words: what happened and what to do. Code lets the client offer the fix.
type Problem struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

type Content struct {
	ID          string   `json:"id"`
	URL         string   `json:"url"`
	Kind        string   `json:"kind"`
	Title       string   `json:"title"`
	Text        string   `json:"text"`
	Topics      []string `json:"topics"`
	Author      string   `json:"author"`
	PublishedAt int64    `json:"publishedAt,omitempty"`
	Likes       *int64   `json:"likes,omitempty"`
	Collects    *int64   `json:"collects,omitempty"`
	Comments    *int64   `json:"comments,omitempty"`
	Shares      *int64   `json:"shares,omitempty"`
	Views       *int64   `json:"views,omitempty"`
	HasLive     bool     `json:"hasLive"`
}

type Media struct {
	Type       string    `json:"type"`
	Role       string    `json:"role"`
	Pair       string    `json:"pair,omitempty"`
	Width      int32     `json:"width,omitempty"`
	Height     int32     `json:"height,omitempty"`
	DurationMS int64     `json:"durationMs,omitempty"`
	Default    int       `json:"default"`
	Saved      bool      `json:"saved"`
	Variants   []Variant `json:"variants"`
}

type Variant struct {
	Quality     string `json:"quality,omitempty"`
	Width       int32  `json:"width,omitempty"`
	Height      int32  `json:"height,omitempty"`
	Watermarked *bool  `json:"watermarked,omitempty"`
	Mime        string `json:"mime,omitempty"`
	Size        int64  `json:"size,omitempty"`
	Filename    string `json:"filename"`
}

type asset struct {
	URL      string `json:"url"`
	Referer  string `json:"referer"`
	Filename string `json:"filename"`
	Mime     string `json:"mime,omitempty"`
	// Only TikTok's CDN needs a cookie (its tt_chain_token); it is sent to TikTok hosts alone.
	Cookie string `json:"cookie,omitempty"`
}

// stored is a record as the journal keeps it: the view plus the input to read it again and each file's source.
type stored struct {
	Record
	Source adapter.Input    `json:"source"`
	Assets map[string]asset `json:"assets,omitempty"`
}

func assetKey(media, variant int) string { return fmt.Sprintf("%d/%d", media, variant) }

var platformNames = map[string]string{"douyin": "抖音", "xiaohongshu": "小红书", "bilibili": "哔哩哔哩", "tiktok": "TikTok"}

func platformName(platform string) string {
	if name, ok := platformNames[platform]; ok {
		return name
	}
	return "平台"
}

// bodyText is the work's own caption, without the title the adapters fuse in front of it. A caption with no letter or
// digit (Bilibili fills an empty one with "-") is no caption.
func bodyText(body string) string {
	body = strings.TrimSpace(body)
	if strings.IndexFunc(body, func(r rune) bool { return unicode.IsLetter(r) || unicode.IsNumber(r) }) < 0 {
		return ""
	}
	return body
}

// fill turns one resolution into the record's content, media list and file sources.
func (rec *stored) fill(content adapter.ResolvedContent, allowed func(string) bool, mediaCookie func(string) string) {
	c := &Content{ID: content.PlatformContentID, URL: content.CanonicalURL, Title: strings.TrimSpace(content.Title), Text: bodyText(content.Body),
		Topics: content.Topics, PublishedAt: content.PublishedAt, HasLive: content.HasLivePhoto, Kind: "images"}
	if content.ContentKind == adapter.ContentKindVideo {
		c.Kind = "video"
	}
	if content.Author != nil {
		c.Author = strings.TrimSpace(content.Author.Nickname)
	}
	if m := content.Metrics; m != nil {
		c.Likes, c.Collects, c.Comments, c.Shares, c.Views = m.LikeCount, m.CollectCount, m.CommentCount, m.ShareCount, m.ViewCount
	}
	rec.Content = c
	rec.Media = []Media{}
	rec.Assets = map[string]asset{}
	for _, m := range content.Media {
		media := Media{Type: mediaType(m.MediaType), Role: mediaRole(m.Role), Pair: m.PairID, Width: m.Width, Height: m.Height, DurationMS: m.DurationMS, Variants: []Variant{}}
		mi := len(rec.Media)
		for _, v := range m.URLVariants {
			if !allowed(v.URL) {
				continue
			}
			vi := len(media.Variants)
			name := safeFilename(v.Filename, fmt.Sprintf("%s_%02d%s", safeFilename(content.PlatformContentID, "media"), mi+1, extension(v.MimeType, m.MediaType)))
			a := asset{URL: v.URL, Referer: content.CanonicalURL, Filename: name, Mime: v.MimeType}
			if rec.Platform == string(tiktok.Platform) && mediaCookie != nil {
				a.Referer, a.Cookie = "https://www.tiktok.com/", mediaCookie(v.URL)
			}
			rec.Assets[assetKey(mi, vi)] = a
			media.Variants = append(media.Variants, Variant{Quality: v.Quality, Width: v.Width, Height: v.Height, Watermarked: v.Watermarked, Mime: v.MimeType, Size: v.FileSizeBytes, Filename: name})
		}
		if len(media.Variants) == 0 {
			continue
		}
		media.Default = defaultVariant(media.Variants)
		rec.Media = append(rec.Media, media)
	}
}

// The saved file is the platform's primary variant unless it is known to carry a watermark and a clean one exists.
func defaultVariant(variants []Variant) int {
	for i, v := range variants {
		if v.Watermarked == nil || !*v.Watermarked {
			return i
		}
	}
	return 0
}

func mediaType(t adapter.MediaType) string {
	if t == adapter.MediaTypeVideo {
		return "video"
	}
	return "image"
}

func mediaRole(r adapter.MediaRole) string {
	switch r {
	case adapter.MediaRoleCover:
		return "cover"
	case adapter.MediaRoleLiveStill:
		return "live-still"
	case adapter.MediaRoleLiveMotion:
		return "live-motion"
	default:
		return "primary"
	}
}

func extension(mimeType string, t adapter.MediaType) string {
	if found, _ := mime.ExtensionsByType(mimeType); len(found) > 0 {
		for _, preferred := range []string{".jpg", ".png", ".webp", ".mp4", ".mov", ".heic", ".gif"} {
			for _, ext := range found {
				if ext == preferred {
					return ext
				}
			}
		}
		return found[0]
	}
	if t == adapter.MediaTypeVideo {
		return ".mp4"
	}
	return ".jpg"
}

func safeFilename(name, fallback string) string {
	name = strings.Map(func(r rune) rune {
		if r < 32 || strings.ContainsRune("/\\:*?\"<>|", r) {
			return '_'
		}
		return r
	}, name)
	name = strings.Trim(name, " .")
	if name == "" {
		return fallback
	}
	return name
}

// problemOf says why a work could not be read, in words the user can act on. The adapters' own errors are for logs.
func problemOf(platform string, err error) *Problem {
	name := platformName(platform)
	text := err.Error()
	var netErr net.Error
	var urlErr *url.Error
	switch {
	case errors.Is(err, tiktok.ErrAgeRestricted):
		return &Problem{Code: "tiktok-login", Message: "这个作品有年龄限制，登录 TikTok 后才能读取。登录只保存在本机。"}
	case errors.Is(err, tiktok.ErrLoginCookieRejected):
		return &Problem{Code: "tiktok-login", Message: "已登录 TikTok，但这个账号仍看不了这个作品。确认账号已满 18 岁、能在网页上播放它，或换个账号登录。"}
	case errors.Is(err, douyin.ErrContentUnavailable), errors.Is(err, tiktok.ErrContentUnavailable), errors.Is(err, xiaohongshu.ErrContentUnavailable):
		return &Problem{Code: "unavailable", Message: "作品已删除、设为私密，或" + name + "限制了访问。"}
	case errors.Is(err, xiaohongshu.ErrTooManyMedia):
		return &Problem{Code: "too-many", Message: "这篇笔记的图片太多，超出了一次能读取的数量。"}
	case strings.Contains(text, "browser fallback unavailable"), errors.Is(err, browser.ErrUnavailable):
		return &Problem{Code: "needs-browser", Message: "读取这个" + name + "作品需要本机装有 Google Chrome 或 Microsoft Edge。装好后重新解析。"}
	case errors.Is(err, context.DeadlineExceeded), errors.Is(err, browser.ErrTimeout):
		return &Problem{Code: "timeout", Message: name + "响应太慢，稍后重新解析。"}
	case platform == string(tiktok.Platform) && (errors.As(err, &netErr) || errors.As(err, &urlErr) || strings.Contains(text, "request failed")):
		return &Problem{Code: "network", Message: "连不上 TikTok。解析 TikTok 需要能访问它的网络，换好网络后重新解析。"}
	case errors.As(err, &netErr) || errors.As(err, &urlErr) || strings.Contains(text, "request failed"):
		return &Problem{Code: "network", Message: "连不上" + name + "，检查网络后重新解析。"}
	default:
		return &Problem{Code: "failed", Message: "没能读取这个" + name + "作品，可以稍后重新解析。"}
	}
}

// saveProblem says what is missing after saving: the platform's addresses expire, so reading again fetches new ones.
func saveProblem(media []Media) *Problem {
	missing, video := 0, false
	for _, m := range media {
		if !m.Saved {
			missing++
			video = video || m.Type == "video"
		}
	}
	if missing == 0 {
		return nil
	}
	what := "图片"
	if video {
		what = "视频"
	}
	if missing > 1 {
		what = fmt.Sprintf("%d 个文件", missing)
	}
	return &Problem{Code: "unsaved", Message: what + "没有保存到本机：平台的下载地址可能已过期。重新保存会再读取一次作品，拿到新地址。"}
}
