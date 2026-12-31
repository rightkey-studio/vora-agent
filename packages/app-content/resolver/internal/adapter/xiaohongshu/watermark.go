package xiaohongshu

import (
	"fmt"
	"net/url"
	"sort"
	"strings"
)

// xhsFormatHasWatermark 判断小红书单条格式是否为带平台水印的转码流。
// originVideoKey（direct / sns-video-bd）视为无水印原片；/stream/ 分发流视为含水印。
func xhsFormatHasWatermark(format ytdlpFormat) bool {
	if strings.EqualFold(strings.TrimSpace(format.FormatID), "direct") {
		return false
	}
	rawURL := strings.ToLower(strings.TrimSpace(format.URL))
	if rawURL == "" {
		return false
	}
	if strings.Contains(rawURL, "sns-video-bd.xhscdn.com") {
		return false
	}
	if strings.Contains(rawURL, "/stream/") {
		return true
	}
	return false
}

func xhsStreamObjectKey(rawURL string) string {
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil {
		return strings.TrimSpace(rawURL)
	}
	return strings.TrimSuffix(parsed.Path, "/")
}

func xhsDedupeKey(format ytdlpFormat) string {
	return fmt.Sprintf("%d|%d|%t|%s", format.Width, format.Height, xhsFormatHasWatermark(format), xhsStreamObjectKey(format.URL))
}

func xhsFormatPriority(format ytdlpFormat) int {
	score := 0
	rawURL := strings.ToLower(strings.TrimSpace(format.URL))
	if strings.Contains(rawURL, "sns-bak-") || strings.Contains(rawURL, "-bak-") {
		score -= 10
	}
	if strings.Contains(rawURL, "sns-video-bd.xhscdn.com") {
		score += 20
	}
	if firstPositive(format.FileSize, format.FileSizeApprox) > 0 {
		score += 5
	}
	if strings.Contains(rawURL, "sign=") {
		score += 1
	}
	return score
}

// dedupeXHSFormats 合并同分辨率、同水印状态、同 stream 对象的 CDN 主备镜像。
func dedupeXHSFormats(formats []ytdlpFormat) []ytdlpFormat {
	best := make(map[string]ytdlpFormat)
	priority := make(map[string]int)
	for _, format := range formats {
		if strings.TrimSpace(format.URL) == "" {
			continue
		}
		key := xhsDedupeKey(format)
		p := xhsFormatPriority(format)
		if _, ok := best[key]; !ok || p > priority[key] {
			best[key] = format
			priority[key] = p
		}
	}
	out := make([]ytdlpFormat, 0, len(best))
	for _, format := range best {
		out = append(out, format)
	}
	sort.SliceStable(out, func(i, j int) bool {
		return formatScore(out[i]) > formatScore(out[j])
	})
	return out
}
