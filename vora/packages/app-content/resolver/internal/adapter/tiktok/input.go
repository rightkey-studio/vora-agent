// Package tiktok 是本机版新增的 TikTok 解析器，结构与 douyin 包保持一致：
// 输入提取 → 页面 SSR 数据 → （必要时）临时浏览器 → 媒体探测 → 统一内容模型。
package tiktok

import (
	"net/url"
	"regexp"
	"strings"

	"vora-agent/content-resolver/internal/adapter"
)

// Platform 是 TikTok 在统一内容模型中的平台标识。
// 定义在本包内，避免修改复用的 adapter/platform.go。
const Platform adapter.Platform = "tiktok"

var (
	// 链接前必须是文本开头或非 URL 字符，避免把 example.com/tiktok.com 这类路径误识别为 TikTok 链接。
	tiktokURLRE   = regexp.MustCompile(`(?i)(?:^|[^\w./@-])((?:https?://)?(?:[\w-]+\.)*tiktok\.com(?:/[^\s<>'"]*)?)`)
	contentPathRE = regexp.MustCompile(`/(?:video|photo)/(\d{15,22})(?:[/?#]|$)`)
	mobilePathRE  = regexp.MustCompile(`^/v/(\d{15,22})(?:\.html)?/?$`)
	userPathRE    = regexp.MustCompile(`^/@([\w.\-]{1,64})/`)
	idRE          = regexp.MustCompile(`^\d{15,22}$`)
)

var idQueryKeys = []string{"item_id", "share_item_id", "aweme_id", "itemId"}

const (
	leadingInputPunct  = " \t\r\n'\"`<([{"
	trailingInputPunct = " \t\r\n'\"`<>.,;:!?)]}。，？！、；：）】》"
)

// PageDomains 是页面请求与跳转允许的域名。
var PageDomains = []string{"tiktok.com"}

// ExtractInputs 从分享文本中按出现顺序提取去重后的 TikTok 链接。
func ExtractInputs(text string) []string {
	out := make([]string, 0)
	seen := make(map[string]struct{})
	for _, match := range tiktokURLRE.FindAllStringSubmatch(text, -1) {
		cleaned := cleanInput(match[1])
		if cleaned == "" {
			continue
		}
		if !hasHTTPScheme(cleaned) {
			cleaned = "https://" + cleaned
		}
		parsed, err := url.Parse(cleaned)
		if err != nil || !hostIsTikTok(parsed.Hostname()) || strings.Trim(parsed.Path, "/") == "" {
			continue
		}
		key := cleaned
		if id := ContentID(cleaned); id != "" {
			key = id
		}
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, cleaned)
	}
	return out
}

// StripURLs 移除文本中的 TikTok 链接，防止其他平台的“纯数字 ID”提取误把 TikTok 作品 ID 当成抖音 ID。
func StripURLs(text string) string {
	return tiktokURLRE.ReplaceAllStringFunc(text, func(m string) string {
		// 保留匹配开头的分隔字符，只替换链接本身。
		sub := tiktokURLRE.FindStringSubmatch(m)
		return strings.TrimSuffix(m, sub[1]) + " "
	})
}

// NormalizeInput 将带作品 ID 的链接统一成 https://www.tiktok.com/@用户/video/ID；短链接原样返回，由请求跟随跳转。
func NormalizeInput(raw string) string {
	cleaned := cleanInput(raw)
	if idRE.MatchString(cleaned) {
		return videoURL("", cleaned)
	}
	if !hasHTTPScheme(cleaned) {
		cleaned = "https://" + cleaned
	}
	parsed, err := url.Parse(cleaned)
	if err != nil {
		return cleaned
	}
	if id := ContentID(cleaned); id != "" {
		user := ""
		if m := userPathRE.FindStringSubmatch(parsed.Path); len(m) == 2 {
			user = m[1]
		}
		return videoURL(user, id)
	}
	return cleaned
}

// ContentID 从链接路径或 query 中取出作品 ID；短链接返回空字符串。
func ContentID(raw string) string {
	cleaned := cleanInput(raw)
	if idRE.MatchString(cleaned) {
		return cleaned
	}
	parsed, err := url.Parse(cleaned)
	if err != nil {
		return ""
	}
	if m := contentPathRE.FindStringSubmatch(parsed.Path + "/"); len(m) == 2 {
		return m[1]
	}
	if m := mobilePathRE.FindStringSubmatch(parsed.Path); len(m) == 2 {
		return m[1]
	}
	query := parsed.Query()
	for _, key := range idQueryKeys {
		if v := query.Get(key); idRE.MatchString(v) {
			return v
		}
	}
	return ""
}

// videoURL 生成作品页地址。TikTok 对 /video/ 路径的用户名不做校验，未知时使用空用户名。
func videoURL(user, id string) string {
	return "https://www.tiktok.com/@" + user + "/video/" + id
}

// CanonicalURL 返回作品的稳定公开地址。
func CanonicalURL(item Item) string {
	if !idRE.MatchString(item.ID) {
		return ""
	}
	kind := "video"
	if len(item.Images) > 0 {
		kind = "photo"
	}
	return "https://www.tiktok.com/@" + item.AuthorUniqueID + "/" + kind + "/" + item.ID
}

func hostIsTikTok(host string) bool {
	host = strings.TrimSuffix(strings.ToLower(host), ".")
	return host == "tiktok.com" || strings.HasSuffix(host, ".tiktok.com")
}

func cleanInput(value string) string {
	return strings.Trim(strings.Trim(strings.TrimSpace(value), leadingInputPunct), trailingInputPunct)
}

func hasHTTPScheme(value string) bool {
	lower := strings.ToLower(value)
	return strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://")
}
