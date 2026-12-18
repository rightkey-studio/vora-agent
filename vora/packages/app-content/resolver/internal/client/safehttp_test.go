package client

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestAllowedURLBlocksUnsafeTargets(t *testing.T) {
	allowed := []string{"douyin.com", "douyinvod.com"}
	tests := []struct {
		name    string
		rawURL  string
		wantOK  bool
		comment string
	}{
		{name: "allowed subdomain", rawURL: "https://www.douyin.com/share/video/7333333333333333333/", wantOK: true},
		{name: "allowed standard http port", rawURL: "http://www.douyin.com:80/share/video/7333333333333333333/", wantOK: true},
		{name: "reject unsupported scheme", rawURL: "file://www.douyin.com/share/video/1", wantOK: false},
		{name: "reject userinfo", rawURL: "https://user:pass@www.douyin.com/share/video/1", wantOK: false},
		{name: "reject nonstandard port", rawURL: "https://www.douyin.com:444/share/video/1", wantOK: false},
		{name: "reject localhost", rawURL: "http://localhost/share/video/1", wantOK: false},
		{name: "reject loopback ip", rawURL: "http://127.0.0.1/share/video/1", wantOK: false},
		{name: "reject private ip", rawURL: "http://192.168.1.8/share/video/1", wantOK: false},
		{name: "reject suffix trick", rawURL: "https://www.douyin.com.evil.example/share/video/1", wantOK: false},
		{name: "reject prefix trick", rawURL: "https://evil-douyin.com/share/video/1", wantOK: false},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := AllowedURL(tt.rawURL, allowed, false); got != tt.wantOK {
				t.Fatalf("AllowedURL(%q) = %v, want %v", tt.rawURL, got, tt.wantOK)
			}
		})
	}
}

func TestNewSafeHTTPClientUsesSharedSafeEgressClient(t *testing.T) {
	t.Setenv("HTTPS_PROXY", "http://127.0.0.1:1082")

	client := NewSafeHTTPClient(time.Second, false)
	if client.Transport == nil || client.CheckRedirect == nil {
		t.Fatalf("safe client = %#v, want shared transport and redirect policy", client)
	}
}

func TestProbeTrustedMediaAllowsUnknownPublicHost(t *testing.T) {
	var sawRange bool
	client := &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if req.URL.Host != "cdn-new.example.com" {
			t.Fatalf("host = %q, want cdn-new.example.com", req.URL.Host)
		}
		sawRange = req.Header.Get("Range") == "bytes=0-0"
		if req.Header.Get("User-Agent") != "test-agent" {
			t.Fatalf("user-agent = %q", req.Header.Get("User-Agent"))
		}
		return mediaResponse(http.StatusPartialContent, http.Header{
			"Content-Type":  {"video/mp4"},
			"Content-Range": {"bytes 0-0/7195434"},
		}), nil
	})}

	probe, err := ProbeTrustedMedia(context.Background(), MediaProbeRequest{
		URL:        "https://cdn-new.example.com/video.mp4",
		Referer:    "https://www.douyin.com/video/1",
		UserAgent:  "test-agent",
		HTTPClient: client,
		Timeout:    time.Second,
	})
	if err != nil {
		t.Fatalf("ProbeTrustedMedia() error = %v", err)
	}
	if !sawRange {
		t.Fatal("ProbeTrustedMedia should send a single-byte Range probe")
	}
	if probe.FileSizeBytes != 7_195_434 {
		t.Fatalf("FileSizeBytes = %d, want 7195434", probe.FileSizeBytes)
	}
}

func TestProbeTrustedMediaBlocksUnsafeTargets(t *testing.T) {
	tests := []struct {
		name string
		url  string
	}{
		{name: "scheme", url: "file://cdn.example.com/video.mp4"},
		{name: "userinfo", url: "https://user:pass@cdn.example.com/video.mp4"},
		{name: "non standard port", url: "https://cdn.example.com:444/video.mp4"},
		{name: "localhost", url: "http://localhost/video.mp4"},
		{name: "private ip", url: "http://192.168.1.10/video.mp4"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := ProbeTrustedMedia(context.Background(), MediaProbeRequest{
				URL: tt.url,
				HTTPClient: &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
					t.Fatal("unsafe target should be rejected before request")
					return nil, nil
				})},
				Timeout: time.Second,
			})
			if err == nil {
				t.Fatalf("ProbeTrustedMedia(%q) succeeded, want error", tt.url)
			}
		})
	}
}

func TestProbeTrustedMediaBlocksUnsafeRedirect(t *testing.T) {
	client := &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		return &http.Response{
			StatusCode: http.StatusFound,
			Header:     http.Header{"Location": {"http://127.0.0.1/private.mp4"}},
			Body:       io.NopCloser(strings.NewReader("")),
			Request:    req,
		}, nil
	})}

	_, err := ProbeTrustedMedia(context.Background(), MediaProbeRequest{
		URL:        "https://cdn-new.example.com/video.mp4",
		HTTPClient: client,
		Timeout:    time.Second,
	})
	if err == nil {
		t.Fatal("ProbeTrustedMedia should reject redirect to unsafe target")
	}
}

func TestProbeTrustedMediaReportsSafeRedirectMetadata(t *testing.T) {
	client := &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		switch req.URL.Hostname() {
		case "entry.example.test":
			return &http.Response{
				StatusCode: http.StatusFound,
				Header:     http.Header{"Location": {"https://final.example.test/media/video.mp4?token=private#fragment"}},
				Body:       io.NopCloser(strings.NewReader("")),
				Request:    req,
			}, nil
		case "final.example.test":
			return mediaResponse(http.StatusPartialContent, http.Header{
				"Content-Type":  {"video/mp4"},
				"Content-Range": {"bytes 0-0/4096"},
			}), nil
		default:
			t.Fatalf("unexpected host %q", req.URL.Hostname())
			return nil, nil
		}
	})}

	probe, err := ProbeTrustedMedia(context.Background(), MediaProbeRequest{
		URL:        "https://entry.example.test/start?token=private",
		HTTPClient: client,
		Timeout:    time.Second,
	})
	if err != nil {
		t.Fatalf("ProbeTrustedMedia() error = %v", err)
	}
	if probe.RedirectCount != 1 {
		t.Fatalf("RedirectCount = %d, want 1", probe.RedirectCount)
	}
	if probe.FinalHost != "final.example.test" {
		t.Fatalf("FinalHost = %q, want hostname only", probe.FinalHost)
	}
	if probe.Duration <= 0 {
		t.Fatalf("Duration = %v, want positive total probe duration", probe.Duration)
	}
}

func TestProbeTrustedMediaRejectsUnexpectedResponses(t *testing.T) {
	tests := []struct {
		name       string
		statusCode int
		header     http.Header
	}{
		{name: "bad status", statusCode: http.StatusForbidden, header: http.Header{"Content-Type": {"video/mp4"}}},
		{name: "bad content type", statusCode: http.StatusOK, header: http.Header{"Content-Type": {"text/html"}}},
		{name: "image content type by default", statusCode: http.StatusOK, header: http.Header{"Content-Type": {"image/jpeg"}}},
		{name: "missing content type", statusCode: http.StatusOK, header: http.Header{}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			client := &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
				return mediaResponse(tt.statusCode, tt.header), nil
			})}
			_, err := ProbeTrustedMedia(context.Background(), MediaProbeRequest{
				URL:        "https://cdn-new.example.com/video.mp4",
				HTTPClient: client,
				Timeout:    time.Second,
			})
			if err == nil {
				t.Fatal("ProbeTrustedMedia succeeded, want error")
			}
		})
	}
}

func TestProbeTrustedMediaAcceptsCallerSpecifiedContentTypePrefix(t *testing.T) {
	client := &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		return mediaResponse(http.StatusPartialContent, http.Header{
			"Content-Type":  {"image/jpeg"},
			"Content-Range": {"bytes 0-0/2048"},
		}), nil
	})}

	probe, err := ProbeTrustedMedia(context.Background(), MediaProbeRequest{
		URL:                        "https://cdn-new.example.com/image.jpg",
		HTTPClient:                 client,
		Timeout:                    time.Second,
		AllowedContentTypePrefixes: []string{"image/", "application/octet-stream"},
	})
	if err != nil {
		t.Fatalf("ProbeTrustedMedia() error = %v", err)
	}
	if probe.FileSizeBytes != 2048 {
		t.Fatalf("FileSizeBytes = %d, want 2048", probe.FileSizeBytes)
	}
	if probe.ContentType != "image/jpeg" {
		t.Fatalf("ContentType = %q, want image/jpeg", probe.ContentType)
	}
}

func TestProbeTrustedMediaRedactsUnexpectedContentType(t *testing.T) {
	const secret = "Authorization=media-secret"
	client := &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		return mediaResponse(http.StatusOK, http.Header{"Content-Type": {"text/html; " + secret}}), nil
	})}

	_, err := ProbeTrustedMedia(context.Background(), MediaProbeRequest{
		URL: "https://cdn-new.example.com/video.mp4", HTTPClient: client, Timeout: time.Second,
	})
	if err == nil {
		t.Fatal("unexpected content type accepted")
	}
	if strings.Contains(err.Error(), secret) {
		t.Fatalf("content type leaked in error: %q", err)
	}
}

func TestFileSizeBytes(t *testing.T) {
	tests := []struct {
		name          string
		statusCode    int
		contentRange  string
		contentLength string
		want          int64
	}{
		{name: "content range total", statusCode: http.StatusPartialContent, contentRange: "bytes 0-0/7195434", contentLength: "1", want: 7_195_434},
		{name: "ok content length", statusCode: http.StatusOK, contentLength: "52428801", want: 52_428_801},
		{name: "missing size", statusCode: http.StatusPartialContent, contentRange: "bytes 0-0/*", want: 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := FileSizeBytes(tt.statusCode, tt.contentRange, tt.contentLength); got != tt.want {
				t.Fatalf("FileSizeBytes() = %d, want %d", got, tt.want)
			}
		})
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (fn roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return fn(req)
}

func mediaResponse(statusCode int, header http.Header) *http.Response {
	return &http.Response{
		StatusCode: statusCode,
		Header:     header,
		Body:       io.NopCloser(strings.NewReader("x")),
	}
}
