package detect

import (
	"html"
	"net/url"
	"regexp"
	"strings"

	"vora-agent/content-resolver/internal/adapter"
)

var supportedURLRE = regexp.MustCompile(`(?i)(?:https?://)?(?:[\w-]+\.)?(?:xhslink\.(?:com|cn)|xiaohongshu\.com|b23\.tv|bilibili\.com)[^\s<>'"]*`)

const (
	leadingPunct  = " \t\r\n'\"`<([{"
	trailingPunct = " \t\r\n'\"`<>.,;:!?)]}。，？！、；：）】》"
)

// Extract 从分享文本中抽取已支持平台 URL。
func Extract(input string) ([]adapter.Input, error) {
	cleanedInput := html.UnescapeString(strings.TrimSpace(input))
	matches := supportedURLRE.FindAllString(cleanedInput, -1)
	if len(matches) == 0 {
		return nil, nil
	}

	out := make([]adapter.Input, 0, len(matches))
	seen := make(map[string]struct{}, len(matches))
	for _, match := range matches {
		candidate := cleanURL(match)
		if candidate == "" {
			continue
		}
		if !hasHTTPScheme(candidate) {
			candidate = "https://" + candidate
		}
		platform, ok := platformForURL(candidate)
		if !ok {
			continue
		}
		rawInput := input
		canonicalURL := candidate
		dedupeURL := candidate
		if platform == adapter.PlatformXiaohongshu {
			canonicalURL = publicXHSURL(candidate)
			rawInput = canonicalURL
			dedupeURL = canonicalURL
		}
		key := string(platform) + "\x00" + dedupeURL
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, adapter.Input{
			RawInput:     rawInput,
			Platform:     platform,
			URL:          candidate,
			CanonicalURL: canonicalURL,
		})
	}
	return out, nil
}

func publicXHSURL(rawURL string) string {
	parsed, err := url.Parse(rawURL)
	if err != nil {
		return rawURL
	}
	parsed.RawQuery = ""
	parsed.ForceQuery = false
	parsed.Fragment = ""
	return parsed.String()
}

func platformForURL(rawURL string) (adapter.Platform, bool) {
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil {
		return "", false
	}
	host := strings.TrimSuffix(strings.ToLower(parsed.Hostname()), ".")
	switch {
	case host == "xhslink.com" || host == "xhslink.cn" || host == "xiaohongshu.com" || strings.HasSuffix(host, ".xiaohongshu.com"):
		return adapter.PlatformXiaohongshu, true
	case host == "b23.tv" || host == "bilibili.com" || strings.HasSuffix(host, ".bilibili.com"):
		return adapter.PlatformBilibili, true
	default:
		return "", false
	}
}

func cleanURL(value string) string {
	return strings.Trim(strings.Trim(value, leadingPunct), trailingPunct)
}

func hasHTTPScheme(value string) bool {
	lower := strings.ToLower(strings.TrimSpace(value))
	return strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://")
}
