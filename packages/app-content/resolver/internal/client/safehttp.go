package client

import (
	"context"
	"errors"
	"fmt"
	"io"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	sharedhttp "vora-agent/content-resolver/internal/httpclient"
)

const defaultMediaProbeTimeout = 45 * time.Second

// MediaProbe 是可信解析媒体 URL 的轻量探测结果。
type MediaProbe struct {
	FileSizeBytes int64
	ContentType   string
	RedirectCount int
	FinalHost     string
	Duration      time.Duration
}

// MediaProbeRequest 描述一次可信解析媒体 URL 的安全探测请求。
type MediaProbeRequest struct {
	URL                        string
	Referer                    string
	UserAgent                  string
	HTTPClient                 *http.Client
	Timeout                    time.Duration
	AllowPrivateNetworks       bool
	AllowedContentTypePrefixes []string
}

// AllowedURL 校验外部 URL 的协议、端口、userinfo、allowlist 和私网地址边界。
func AllowedURL(rawURL string, allowedDomains []string, allowPrivateNetworks bool) bool {
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil {
		return false
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return false
	}
	if parsed.User != nil || !allowedPort(parsed) {
		return false
	}
	host := strings.TrimSuffix(strings.ToLower(parsed.Hostname()), ".")
	if host == "" || host == "localhost" {
		return false
	}
	if ip := net.ParseIP(host); ip != nil {
		return (allowPrivateNetworks || isPublicIP(ip)) && hostMatchesAllowed(host, allowedDomains)
	}
	return hostMatchesAllowed(host, allowedDomains)
}

// NewSafeHTTPClient 构造带 DNS 解析私网拦截的 HTTP client，用于 resolver 外部请求。
func NewSafeHTTPClient(timeout time.Duration, allowPrivateNetworks bool) *http.Client {
	return sharedhttp.NewSafeEgressClient(sharedhttp.SafeEgressOptions{
		Timeout: timeout,
		Policy:  mediaEgressPolicy(allowPrivateNetworks),
	})
}

// AllowedMediaURL reports whether a provider-attested media URL satisfies the
// generic outbound network boundary. It intentionally contains no provider or
// CDN domain knowledge.
func AllowedMediaURL(rawURL string, allowPrivateNetworks bool) bool {
	return sharedhttp.ValidateEgressURL(rawURL, mediaEgressPolicy(allowPrivateNetworks)) == nil
}

// ProbeTrustedMedia 对已由平台解析链路产出的媒体 URL 做通用安全检查和 Range 探测。
func ProbeTrustedMedia(ctx context.Context, input MediaProbeRequest) (MediaProbe, error) {
	if ctx == nil {
		ctx = context.Background()
	}
	if err := validateTrustedMediaURL(input.URL, input.AllowPrivateNetworks); err != nil {
		return MediaProbe{}, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, strings.TrimSpace(input.URL), nil)
	if err != nil {
		return MediaProbe{}, errors.New("media request is invalid")
	}
	req.Header.Set("Range", "bytes=0-0")
	req.Header.Set("Accept", "*/*")
	if userAgent := strings.TrimSpace(input.UserAgent); userAgent != "" {
		req.Header.Set("User-Agent", userAgent)
	}
	if referer := strings.TrimSpace(input.Referer); referer != "" {
		req.Header.Set("Referer", referer)
	}

	redirectCount := 0
	finalHost := strings.TrimSuffix(strings.ToLower(req.URL.Hostname()), ".")
	startedAt := time.Now()
	resp, err := trustedMediaHTTPClient(input, func(redirect *http.Request) {
		redirectCount++
		finalHost = strings.TrimSuffix(strings.ToLower(redirect.URL.Hostname()), ".")
	}).Do(req)
	if err != nil {
		return MediaProbe{}, errors.New("media request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusPartialContent {
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 1024))
		return MediaProbe{}, fmt.Errorf("media status %d", resp.StatusCode)
	}
	contentType := normalizedMediaContentType(resp.Header.Get("Content-Type"))
	if !allowedMediaContentType(contentType, input.AllowedContentTypePrefixes) {
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 1024))
		return MediaProbe{}, errors.New("media url returned unsupported content type")
	}
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 1))
	if resp.Request != nil && resp.Request.URL != nil {
		finalHost = strings.TrimSuffix(strings.ToLower(resp.Request.URL.Hostname()), ".")
	}
	return MediaProbe{
		FileSizeBytes: FileSizeBytes(resp.StatusCode, resp.Header.Get("Content-Range"), resp.Header.Get("Content-Length")),
		ContentType:   contentType,
		RedirectCount: redirectCount,
		FinalHost:     finalHost,
		Duration:      time.Since(startedAt),
	}, nil
}

func allowedMediaContentType(contentType string, prefixes []string) bool {
	if contentType == "" {
		return false
	}
	if len(prefixes) == 0 {
		prefixes = []string{"video/", "application/octet-stream"}
	}
	for _, prefix := range prefixes {
		prefix = strings.ToLower(strings.TrimSpace(prefix))
		if prefix != "" && strings.HasPrefix(contentType, prefix) {
			return true
		}
	}
	return false
}

func normalizedMediaContentType(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return ""
	}
	mediaType, _, err := mime.ParseMediaType(value)
	if err == nil {
		return strings.ToLower(strings.TrimSpace(mediaType))
	}
	if separator := strings.IndexByte(value, ';'); separator >= 0 {
		value = value[:separator]
	}
	return strings.ToLower(strings.TrimSpace(value))
}

// FileSizeBytes 从媒体探测响应头中提取总大小；无法判断时返回 0。
func FileSizeBytes(statusCode int, contentRange, contentLength string) int64 {
	if slash := strings.LastIndex(contentRange, "/"); slash >= 0 && slash+1 < len(contentRange) {
		total := strings.TrimSpace(contentRange[slash+1:])
		if total != "*" {
			if value, err := parsePositiveInt(total); err == nil {
				return value
			}
		}
	}
	if statusCode == http.StatusOK {
		if value, err := parsePositiveInt(strings.TrimSpace(contentLength)); err == nil {
			return value
		}
	}
	return 0
}

func trustedMediaHTTPClient(input MediaProbeRequest, onRedirect func(*http.Request)) *http.Client {
	timeout := input.Timeout
	if timeout <= 0 {
		timeout = defaultMediaProbeTimeout
	}
	base := input.HTTPClient
	if base == nil {
		base = NewSafeHTTPClient(timeout, input.AllowPrivateNetworks)
	}
	client := *base
	if client.Timeout <= 0 {
		client.Timeout = timeout
	}
	originalRedirect := base.CheckRedirect
	client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) >= 5 {
			return errors.New("media redirect limit exceeded")
		}
		if err := validateTrustedMediaURL(req.URL.String(), input.AllowPrivateNetworks); err != nil {
			return err
		}
		if onRedirect != nil {
			onRedirect(req)
		}
		if originalRedirect != nil {
			return originalRedirect(req, via)
		}
		return nil
	}
	return &client
}

func validateTrustedMediaURL(rawURL string, allowPrivateNetworks bool) error {
	if err := sharedhttp.ValidateEgressURL(rawURL, mediaEgressPolicy(allowPrivateNetworks)); err != nil {
		return errors.New("media url is rejected")
	}
	return nil
}

func mediaEgressPolicy(allowPrivateNetworks bool) sharedhttp.EgressPolicy {
	allowFakeIP, _ := strconv.ParseBool(strings.TrimSpace(os.Getenv("CONTENT_MEDIA_ALLOW_FAKE_IP")))
	return sharedhttp.EgressPolicy{
		AllowPrivateNetworks: allowPrivateNetworks,
		AllowFakeIP:          allowFakeIP,
	}
}

func allowedPort(parsed *url.URL) bool {
	port := parsed.Port()
	if port == "" {
		return true
	}
	switch parsed.Scheme {
	case "http":
		return port == "80"
	case "https":
		return port == "443"
	default:
		return false
	}
}

func hostMatchesAllowed(host string, allowedDomains []string) bool {
	for _, allowed := range allowedDomains {
		domain := strings.TrimSuffix(strings.ToLower(strings.TrimSpace(allowed)), ".")
		if domain == "" {
			continue
		}
		if host == domain || strings.HasSuffix(host, "."+domain) {
			return true
		}
	}
	return false
}

func parsePositiveInt(value string) (int64, error) {
	parsed, err := strconv.ParseInt(value, 10, 64)
	if err != nil {
		return 0, err
	}
	if parsed <= 0 {
		return 0, errors.New("not positive")
	}
	return parsed, nil
}

func isPublicIP(ip net.IP) bool {
	return !ip.IsLoopback() &&
		!ip.IsPrivate() &&
		!ip.IsLinkLocalUnicast() &&
		!ip.IsLinkLocalMulticast() &&
		!ip.IsUnspecified() &&
		!ip.IsMulticast()
}
