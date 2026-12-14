package douyin

import (
	"net/url"
	"regexp"
	"strings"
)

var (
	douyinURLRE   = regexp.MustCompile(`(?i)(?:https?://)?(?:[\w.-]+\.)?(?:douyin|iesdouyin)\.com[^\s<>'"]*`)
	videoIDRE     = regexp.MustCompile(`(?:^|[^\d])(\d{16,20})(?:[^\d]|$)`)
	contentPathRE = regexp.MustCompile(`/(share/)?(video|note)/(\d+)`)
)

var videoIDQueryKeys = map[string]struct{}{
	"aweme_id": {},
	"item_id":  {},
	"modal_id": {},
	"group_id": {},
	"video_id": {},
}

const (
	leadingInputPunct  = " \t\r\n'\"`<([{"
	trailingInputPunct = " \t\r\n'\"`<>.,;:!?)]}。，？！、；：）】》"
)

// ExtractInputs 从分享文本中提取 Douyin URL 或 16-20 位视频 ID，并按出现顺序去重。
func ExtractInputs(values []string) []string {
	inputs := make([]string, 0, len(values))
	seen := make(map[string]struct{})
	appendInput := func(candidate string) {
		cleaned := cleanInput(candidate)
		if cleaned == "" {
			return
		}
		if douyinURLRE.MatchString(cleaned) && !hasHTTPScheme(cleaned) {
			cleaned = "https://" + cleaned
		}
		if _, ok := seen[cleaned]; ok {
			return
		}
		seen[cleaned] = struct{}{}
		inputs = append(inputs, cleaned)
	}
	for _, value := range values {
		for _, match := range douyinURLRE.FindAllString(value, -1) {
			appendInput(match)
		}
		scrubbed := douyinURLRE.ReplaceAllString(value, " ")
		for _, match := range videoIDRE.FindAllStringSubmatch(scrubbed, -1) {
			appendInput(match[1])
		}
	}
	return inputs
}

// NormalizeInput 将 Douyin 长链、query 参数或纯内容 ID 归一为无 query 的平台 URL。
func NormalizeInput(value string) string {
	cleaned := cleanInput(value)
	if isVideoID(cleaned) {
		return shareURL(cleaned)
	}
	if douyinURLRE.MatchString(cleaned) && !hasHTTPScheme(cleaned) {
		cleaned = "https://" + cleaned
	}
	parsed, err := url.Parse(cleaned)
	if err != nil {
		return cleaned
	}
	pathMatch := contentPathRE.FindStringSubmatch(parsed.Path)
	if len(pathMatch) == 4 {
		if pathMatch[2] == "note" {
			return noteURL(pathMatch[3])
		}
		if pathMatch[1] == "share/" {
			return shareURL(pathMatch[3])
		}
		return videoURL(pathMatch[3])
	}
	query := parsed.Query()
	for key := range videoIDQueryKeys {
		if id := query.Get(key); isVideoID(id) {
			return shareURL(id)
		}
	}
	return cleaned
}

func cleanInput(value string) string {
	return strings.Trim(strings.Trim(value, leadingInputPunct), trailingInputPunct)
}

func hasHTTPScheme(value string) bool {
	lower := strings.ToLower(value)
	return strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://")
}

func isVideoID(value string) bool {
	return regexp.MustCompile(`^\d{16,20}$`).MatchString(value)
}

func shareURL(videoID string) string {
	return "https://www.douyin.com/share/video/" + videoID + "/"
}

func videoURL(contentID string) string {
	return "https://www.douyin.com/video/" + contentID
}

func noteURL(contentID string) string {
	return "https://www.douyin.com/note/" + contentID
}

// CanonicalURL 根据已抽取内容类型生成无 query 的稳定 URL。
func CanonicalURL(item Item) string {
	if !isVideoID(strings.TrimSpace(item.ID)) {
		return ""
	}
	if len(item.Images) > 0 {
		return noteURL(item.ID)
	}
	return videoURL(item.ID)
}
