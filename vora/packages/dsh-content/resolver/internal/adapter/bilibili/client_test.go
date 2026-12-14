package bilibili

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"

	safeclient "vora-agent/content-resolver/internal/client"
)

func TestClientAcceptsProviderAttestedUnlistedPublicMedia(t *testing.T) {
	client := NewClient()
	requests := 0
	client.httpClient = &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		requests++
		return mediaResponse(http.StatusPartialContent, "video/mp4"), nil
	})}

	_, err := client.openMedia(context.Background(), "https://media.evil.example/video.mp4", "https://www.bilibili.com/video/BV1ziEr6eErG/")
	if err != nil {
		t.Fatalf("openMedia() rejected provider-attested public host: %v", err)
	}
	if requests != 1 {
		t.Fatalf("provider-attested media made %d requests, want 1", requests)
	}
}

func TestClientMediaNetworkBoundaries(t *testing.T) {
	tests := []struct {
		name     string
		mediaURL string
		wantOK   bool
	}{
		{name: "bilivideo subdomain", mediaURL: "https://upos-sz-mirrorcos.bilivideo.com/video.mp4", wantOK: true},
		{name: "exact mcdn host", mediaURL: "https://mcdn.bilivideo.cn/video.mp4", wantOK: true},
		{name: "unlisted public host", mediaURL: "https://not-mcdn.bilivideo.cn/video.mp4", wantOK: true},
		{name: "arbitrary public host", mediaURL: "https://media.example/video.mp4", wantOK: true},
		{name: "private host", mediaURL: "http://127.0.0.1/video.mp4"},
		{name: "unsafe port", mediaURL: "https://media.example:444/video.mp4"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			client := NewClient()
			probes := 0
			client.probeMedia = func(context.Context, string, string) (safeclient.MediaProbe, error) {
				probes++
				return safeclient.MediaProbe{ContentType: "video/mp4"}, nil
			}

			_, err := client.openMedia(context.Background(), tt.mediaURL, "https://www.bilibili.com/video/BV1ziEr6eErG/")
			if tt.wantOK {
				if err != nil || probes != 1 {
					t.Fatalf("openMedia() error/probes = %v/%d, want nil/1", err, probes)
				}
				return
			}
			if err == nil || probes != 0 {
				t.Fatalf("openMedia() error/probes = %v/%d, want rejection before probe", err, probes)
			}
		})
	}
}

func TestClientAllowsPublicMediaRedirectAndRejectsPrivateRedirect(t *testing.T) {
	tests := []struct {
		name        string
		redirectURL string
		wantErr     bool
	}{
		{name: "bilivideo redirect", redirectURL: "https://cdn.bilivideo.com/final.mp4"},
		{name: "unlisted public redirect", redirectURL: "https://media.evil.example/final.mp4"},
		{name: "private redirect", redirectURL: "http://127.0.0.1/final.mp4", wantErr: true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			client := NewClient()
			client.httpClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
				switch req.URL.Hostname() {
				case "upos-sz-mirrorcos.bilivideo.com":
					return &http.Response{
						StatusCode: http.StatusFound,
						Header:     http.Header{"Location": {tt.redirectURL}},
						Body:       io.NopCloser(strings.NewReader("")),
					}, nil
				default:
					return mediaResponse(http.StatusPartialContent, "video/mp4"), nil
				}
			})}

			_, err := client.openMedia(context.Background(), "https://upos-sz-mirrorcos.bilivideo.com/start.mp4", "https://www.bilibili.com/video/BV1ziEr6eErG/")
			if tt.wantErr && err == nil {
				t.Fatal("openMedia() followed a private-network redirect")
			}
			if !tt.wantErr && err != nil {
				t.Fatalf("openMedia() error = %v", err)
			}
		})
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (fn roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return fn(req)
}

func jsonResponse(body string) (*http.Response, error) {
	return &http.Response{
		StatusCode: http.StatusOK,
		Header:     http.Header{"Content-Type": []string{"application/json"}},
		Body:       io.NopCloser(strings.NewReader(body)),
	}, nil
}

func mediaResponse(statusCode int, contentType string) *http.Response {
	return &http.Response{
		StatusCode: statusCode,
		Header: http.Header{
			"Content-Type":  {contentType},
			"Content-Range": {"bytes 0-0/1024"},
		},
		Body: io.NopCloser(strings.NewReader("x")),
	}
}
