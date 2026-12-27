package main

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"mime"
	"net"
	"net/url"
	"slices"
	"strings"
	"time"
	"unicode"

	"vora-agent/content-resolver/internal/adapter"
	"vora-agent/content-resolver/internal/adapter/douyin"
	"vora-agent/content-resolver/internal/adapter/tiktok"
	"vora-agent/content-resolver/internal/adapter/xiaohongshu"
	"vora-agent/content-resolver/internal/browser"
)

// Record states. A download reads its link (parsing), then puts the files into the download folder (saving). It ends
// done, partial when some files are missing, failed when all are, or stopped by the person.
const (
	stateParsing = "parsing"
	stateSaving  = "saving"
	stateDone    = "done"
	statePartial = "partial"
	stateFailed  = "failed"
	stateStopped = "stopped"
)

// Record is what the client sees. Source addresses and cookies stay in stored and never leave the service.
type Record struct {
	ID       string   `json:"id"`
	Input    string   `json:"input"`
	Platform string   `json:"platform"`
	State    string   `json:"state"`
	Problem  *Problem `json:"problem,omitempty"`
	Content  *Content `json:"content,omitempty"`
	Media    []Media  `json:"media"`
	// Only lists the pictures that were asked for by themselves, counted from 0; without it the whole work is.
	Only      []int     `json:"only,omitempty"`
	CreatedAt time.Time `json:"createdAt"`
	// UpdatedAt is when the download was last asked for or ended.
	UpdatedAt time.Time `json:"updatedAt"`
	// Worked out for each answer: how far the saving is, and that none of the files is where it was put.
	Progress *Progress `json:"progress,omitempty"`
	Gone     bool      `json:"gone,omitempty"`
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
}

type asset struct {
	URL      string `json:"url"`
	Referer  string `json:"referer"`
	Filename string `json:"filename"`
	Mime     string `json:"mime,omitempty"`
	// Only TikTok's CDN needs a cookie (its tt_chain_token); it is sent to TikTok hosts alone.
	Cookie string `json:"cookie,omitempty"`
}

// stored is a record as the journal keeps it: the view plus the input to read it again, each file's source and where
// the saved ones were put. Copies share its slices and maps, so a change replaces them.
type stored struct {
	Record
	Source adapter.Input    `json:"source"`
	Assets map[string]asset `json:"assets,omitempty"`
	Files  map[int]string   `json:"files,omitempty"`
	Pick   *pick            `json:"pick,omitempty"`
}

// pick is the version of a video the person chose, told by what it is: its place in the list may change between readings.
type pick struct {
	Quality     string `json:"quality,omitempty"`
	Height      int32  `json:"height,omitempty"`
	Watermarked bool   `json:"watermarked,omitempty"`
}

func pickOf(v Variant) pick {
	return pick{Quality: v.Quality, Height: v.Height, Watermarked: v.Watermarked != nil && *v.Watermarked}
}

// pictures groups the media into what a person counts: a video, or a picture together with its live motion.
func (rec *stored) pictures() [][]int {
	motion := map[string]int{}
	for i, m := range rec.Media {
		if m.Role == "live-motion" && m.Pair != "" {
			motion[m.Pair] = i
		}
	}
	out := [][]int{}
	for i, m := range rec.Media {
		if m.Role == "live-motion" || m.Role == "cover" {
			continue
		}
		picture := []int{i}
		if paired, ok := motion[m.Pair]; ok && m.Role == "live-still" {
			picture = append(picture, paired)
		}
		out = append(out, picture)
	}
	return out
}

// wanted is the pictures this record is to have on disk.
func (rec *stored) wanted() [][]int {
	all := rec.pictures()
	if len(rec.Only) == 0 {
		return all
	}
	out := [][]int{}
	for i, picture := range all {
		if slices.Contains(rec.Only, i) {
			out = append(out, picture)
		}
	}
	return out
}

// missing counts the wanted pictures that are not all on disk.
func (rec *stored) missing() int {
	n := 0
	for _, picture := range rec.wanted() {
		if slices.ContainsFunc(picture, func(i int) bool { return !exists(rec.Files[i]) }) {
			n++
		}
	}
	return n
}

// has reports that the asked pictures, or the whole work when none are named, are on disk.
func (rec *stored) has(only []int) bool {
	if len(rec.Only) > 0 && (len(only) == 0 || slices.ContainsFunc(only, func(i int) bool { return !slices.Contains(rec.Only, i) })) {
		return false
	}
	return rec.complete()
}

func (rec *stored) complete() bool { return len(rec.wanted()) > 0 && rec.missing() == 0 }

// here lists the record's files that are still where they were put, in the work's order.
func (rec *stored) here() []string {
	out := []string{}
	for i := range rec.Media {
		if exists(rec.Files[i]) {
			out = append(out, rec.Files[i])
		}
	}
	return out
}

func (rec *stored) keep(media int, path string) {
	files := maps.Clone(rec.Files)
	if files == nil {
		files = map[int]string{}
	}
	files[media] = path
	rec.Files = files
}

// cover is the media a record is shown with, or -1.
func (rec *stored) cover() int {
	for _, fits := range []func(Media) bool{func(m Media) bool { return m.Role == "cover" }, func(m Media) bool { return m.Type == "image" }} {
		if i := slices.IndexFunc(rec.Media, fits); i >= 0 {
			return i
		}
	}
	return -1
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
			media.Variants = append(media.Variants, Variant{Quality: v.Quality, Width: v.Width, Height: v.Height, Watermarked: v.Watermarked, Mime: v.MimeType, Size: v.FileSizeBytes})
		}
		if len(media.Variants) == 0 {
			continue
		}
		media.Default = defaultVariant(media.Variants)
		if rec.Pick != nil && media.Type == "video" {
			if i := slices.IndexFunc(media.Variants, func(v Variant) bool { return pickOf(v) == *rec.Pick }); i >= 0 {
				media.Default = i
			}
		}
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

// problemOf says why a work could not be read, short enough for one line of the list. The adapters' own errors are for logs.
func problemOf(platform string, err error) *Problem {
	name := platformName(platform)
	text := err.Error()
	var netErr net.Error
	var urlErr *url.Error
	switch {
	case errors.Is(err, tiktok.ErrAgeRestricted):
		return &Problem{Code: "tiktok-login", Message: "登录 TikTok 后才能下载"}
	case errors.Is(err, tiktok.ErrLoginCookieRejected):
		return &Problem{Code: "tiktok-login", Message: "这个 TikTok 账号看不了这个作品，换个账号登录"}
	case errors.Is(err, douyin.ErrContentUnavailable), errors.Is(err, tiktok.ErrContentUnavailable), errors.Is(err, xiaohongshu.ErrContentUnavailable):
		return &Problem{Code: "unavailable", Message: "作品已删除、设为私密，或" + name + "限制了访问"}
	case errors.Is(err, xiaohongshu.ErrTooManyMedia):
		return &Problem{Code: "too-many", Message: "这篇笔记的图片太多，超出了一次能下载的数量"}
	case strings.Contains(text, "browser fallback unavailable"), errors.Is(err, browser.ErrUnavailable):
		return &Problem{Code: "needs-browser", Message: "下载这个" + name + "作品需要先装 Google Chrome 或 Microsoft Edge"}
	case errors.Is(err, context.DeadlineExceeded), errors.Is(err, browser.ErrTimeout):
		return &Problem{Code: "timeout", Message: name + "响应太慢，稍后重试"}
	case errors.As(err, &netErr) || errors.As(err, &urlErr) || strings.Contains(text, "request failed"):
		return &Problem{Code: "network", Message: "连不上" + name + "，检查网络后重试"}
	default:
		return &Problem{Code: "failed", Message: "没能读取这个" + name + "作品，稍后重试"}
	}
}

// saveProblem says what is missing after saving, or nil.
func (rec *stored) saveProblem() *Problem {
	missing := rec.missing()
	switch {
	case len(rec.wanted()) == 0:
		return &Problem{Code: "failed", Message: "这个作品里没有能下载的文件"}
	case missing == 0:
		return nil
	case rec.Content.Kind == "video":
		return &Problem{Code: "unsaved", Message: "下载没有完成，检查网络后重试"}
	default:
		return &Problem{Code: "unsaved", Message: fmt.Sprintf("%d 张下载失败", missing)}
	}
}
