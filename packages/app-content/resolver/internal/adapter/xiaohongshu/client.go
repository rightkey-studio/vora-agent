package xiaohongshu

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/url"
	"os/exec"
	"sort"
	"strings"
	"time"

	safeclient "vora-agent/content-resolver/internal/client"
)

const (
	defaultYTDLPPath   = "yt-dlp"
	defaultTimeout     = 45 * time.Second
	defaultMaxJSONSize = 8 << 20
	pageUserAgent      = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124.0 Safari/537.36"
	mediaUserAgent     = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
)

var (
	defaultPageDomains = []string{"xiaohongshu.com", "xhslink.com", "xhslink.cn"}
)

type mediaProbe struct {
	FileSizeBytes int64
	ContentType   string
}

// Client 通过 yt-dlp JSON extraction 解析小红书公开视频。
type Client struct {
	BinaryPath           string
	Timeout              time.Duration
	MaxJSONBytes         int64
	HTTPClient           *http.Client
	AllowPrivateNetworks bool

	runYTDLP   func(context.Context, string) ([]byte, error)
	probeMedia func(context.Context, string, string) (mediaProbe, error)
	fetchPage  func(context.Context, string) ([]byte, string, error)
	// mp4Probe 仅供测试替换读取视频宽高的网络请求。
	mp4Probe func(context.Context, string) (int32, int32, error)
}

// NewClient 构造小红书 adapter。
func NewClient() *Client {
	return &Client{
		BinaryPath:   defaultYTDLPPath,
		Timeout:      defaultTimeout,
		MaxJSONBytes: defaultMaxJSONSize,
		HTTPClient:   safeclient.NewSafeHTTPClient(defaultTimeout, false),
	}
}

func (c *Client) ytdlpJSON(ctx context.Context, rawURL string) ([]byte, error) {
	if c.runYTDLP != nil {
		return c.runYTDLP(ctx, rawURL)
	}
	timeout := c.Timeout
	if timeout <= 0 {
		timeout = defaultTimeout
	}
	runCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	path := strings.TrimSpace(c.BinaryPath)
	if path == "" {
		path = defaultYTDLPPath
	}
	limit := c.MaxJSONBytes
	if limit <= 0 {
		limit = defaultMaxJSONSize
	}
	args := []string{
		"--ignore-config",
		"--dump-single-json",
		"--skip-download",
		"--no-playlist",
		"--no-warnings",
		rawURL,
	}
	cmd, err := ytdlpCommand(runCtx, path, args)
	if err != nil {
		return nil, err
	}
	var stdout limitedBuffer
	stdout.max = limit
	var stderr limitedBuffer
	stderr.max = 4 << 10
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		if runCtx.Err() != nil {
			return nil, errors.New("xiaohongshu: yt-dlp timed out")
		}
		return nil, errors.New("xiaohongshu: yt-dlp extraction failed")
	}
	return stdout.Bytes(), nil
}

func ytdlpCommand(ctx context.Context, path string, args []string) (*exec.Cmd, error) {
	if resolvedPath, err := exec.LookPath(path); err == nil {
		return exec.CommandContext(ctx, resolvedPath, args...), nil
	}
	if path != defaultYTDLPPath {
		return nil, errors.New("xiaohongshu: yt-dlp binary not found")
	}
	pythonPath, err := exec.LookPath("python3")
	if err != nil {
		return nil, errors.New("xiaohongshu: yt-dlp binary not found")
	}
	pythonArgs := append([]string{"-m", "yt_dlp"}, args...)
	return exec.CommandContext(ctx, pythonPath, pythonArgs...), nil
}

func (c *Client) selectFormat(ctx context.Context, payload ytdlpPayload, referer string) (ytdlpFormat, mediaProbe, error) {
	formats := append([]ytdlpFormat(nil), payload.Formats...)
	if strings.TrimSpace(payload.URL) != "" {
		formats = append(formats, ytdlpFormat{FormatID: "url", URL: payload.URL, Ext: payload.Ext, Width: payload.Width, Height: payload.Height, FPS: payload.FPS, FileSize: payload.FileSize, FileSizeApprox: payload.FileSizeApprox, VCodec: payload.VCodec})
	}
	sort.SliceStable(formats, func(i, j int) bool {
		return formatScore(formats[i]) > formatScore(formats[j])
	})
	var errorsSeen []string
	for _, format := range formats {
		if strings.TrimSpace(format.URL) == "" || strings.EqualFold(format.Ext, "m3u8") {
			continue
		}
		if !safeclient.AllowedMediaURL(format.URL, c.AllowPrivateNetworks) {
			errorsSeen = append(errorsSeen, "blocked media host")
			continue
		}
		probe, err := c.openMedia(ctx, format.URL, referer)
		if err != nil {
			errorsSeen = append(errorsSeen, err.Error())
			continue
		}
		return format, probe, nil
	}
	if len(errorsSeen) > 0 {
		return ytdlpFormat{}, mediaProbe{}, errors.New("xiaohongshu: no verified media format")
	}
	return ytdlpFormat{}, mediaProbe{}, errors.New("xiaohongshu: no media format found")
}

func (c *Client) openMedia(ctx context.Context, mediaURL, referer string) (mediaProbe, error) {
	return c.openTrustedMedia(ctx, mediaURL, referer, []string{"video/", "application/octet-stream"})
}

func (c *Client) openTrustedMedia(ctx context.Context, mediaURL, referer string, contentTypes []string) (mediaProbe, error) {
	if c.probeMedia != nil {
		return c.probeMedia(ctx, mediaURL, referer)
	}
	probe, err := safeclient.ProbeTrustedMedia(ctx, safeclient.MediaProbeRequest{
		URL:                        mediaURL,
		Referer:                    referer,
		UserAgent:                  mediaUserAgent,
		HTTPClient:                 c.HTTPClient,
		Timeout:                    c.timeout(),
		AllowPrivateNetworks:       c.AllowPrivateNetworks,
		AllowedContentTypePrefixes: contentTypes,
	})
	if err != nil {
		return mediaProbe{}, errors.New("xiaohongshu: media candidate rejected")
	}
	return mediaProbe{FileSizeBytes: probe.FileSizeBytes, ContentType: probe.ContentType}, nil
}

func (c *Client) timeout() time.Duration {
	if c.Timeout > 0 {
		return c.Timeout
	}
	return defaultTimeout
}

func (c *Client) httpClientForDomains(domains []string) *http.Client {
	base := c.HTTPClient
	if base == nil {
		base = safeclient.NewSafeHTTPClient(c.timeout(), c.AllowPrivateNetworks)
	}
	client := *base
	client.Timeout = c.timeout()
	originalRedirect := base.CheckRedirect
	client.CheckRedirect = func(req *http.Request, via []*http.Request) error {
		if len(via) >= 5 {
			return errors.New("xiaohongshu: redirect rejected")
		}
		if !safeclient.AllowedURL(req.URL.String(), domains, c.AllowPrivateNetworks) {
			return errors.New("xiaohongshu: redirect rejected")
		}
		if originalRedirect != nil {
			return originalRedirect(req, via)
		}
		return nil
	}
	return &client
}

func validXHSInputURL(rawURL string) bool {
	if !safeclient.AllowedURL(rawURL, defaultPageDomains, true) {
		return false
	}
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	return err == nil && parsed.Path != ""
}

type ytdlpPayload struct {
	ID             string        `json:"id"`
	Title          string        `json:"title"`
	Description    string        `json:"description"`
	Tags           []string      `json:"tags"`
	Uploader       string        `json:"uploader"`
	UploaderID     string        `json:"uploader_id"`
	WebpageURL     string        `json:"webpage_url"`
	Duration       float64       `json:"duration"`
	Thumbnail      string        `json:"thumbnail"`
	Timestamp      int64         `json:"timestamp"`
	URL            string        `json:"url"`
	Ext            string        `json:"ext"`
	Width          int           `json:"width"`
	Height         int           `json:"height"`
	FPS            float64       `json:"fps"`
	FileSize       int64         `json:"filesize"`
	FileSizeApprox int64         `json:"filesize_approx"`
	VCodec         string        `json:"vcodec"`
	MimeType       string        `json:"mime_type"`
	Formats        []ytdlpFormat `json:"formats"`
}

type ytdlpFormat struct {
	FormatID       string  `json:"format_id"`
	URL            string  `json:"url"`
	Ext            string  `json:"ext"`
	Width          int     `json:"width"`
	Height         int     `json:"height"`
	FPS            float64 `json:"fps"`
	FileSize       int64   `json:"filesize"`
	FileSizeApprox int64   `json:"filesize_approx"`
	VCodec         string  `json:"vcodec"`
	MimeType       string  `json:"mime_type"`
}

type limitedBuffer struct {
	bytes.Buffer
	max int64
}

func (b *limitedBuffer) Write(p []byte) (int, error) {
	if int64(b.Len()+len(p)) > b.max {
		return 0, errors.New("buffer limit exceeded")
	}
	return b.Buffer.Write(p)
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func firstPositive(values ...int64) int64 {
	for _, value := range values {
		if value > 0 {
			return value
		}
	}
	return 0
}

func secondsToMillis(seconds float64) int64 {
	if seconds <= 0 {
		return 0
	}
	return int64(seconds * 1000)
}

func formatScore(format ytdlpFormat) int64 {
	score := int64(format.Width * format.Height)
	if strings.EqualFold(format.Ext, "mp4") {
		score += 1_000_000_000
	}
	if size := firstPositive(format.FileSize, format.FileSizeApprox); size > 0 {
		score += size / 1024
	}
	return score
}

func fileSizeBytes(statusCode int, contentRange, contentLength string) int64 {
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

func parsePositiveInt(value string) (int64, error) {
	var out int64
	for _, r := range value {
		if r < '0' || r > '9' {
			return 0, errors.New("invalid integer")
		}
		out = out*10 + int64(r-'0')
	}
	if out <= 0 {
		return 0, errors.New("not positive")
	}
	return out, nil
}
