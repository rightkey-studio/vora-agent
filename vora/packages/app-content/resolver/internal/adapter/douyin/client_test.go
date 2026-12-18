package douyin

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestFetchItemFallsBackToAppDetailForItemIDOnlyRouterData(t *testing.T) {
	const contentID = "7660144932606184714"
	const shortURL = "https://v.douyin.com/g1oAuR3lOZw/"
	const finalURL = "https://www.iesdouyin.com/share/video/" + contentID + "/"
	const routerHTML = `<html><script>window._ROUTER_DATA = {"loaderData":{"video_(id)/page":{"itemId":"7660144932606184714"}}}</script></html>`
	const detailJSON = `{
		"status_code": 0,
		"aweme_detail": {
			"aweme_id": "7660144932606184714",
			"desc": "Seedream 5.0 Pro",
			"author": {"nickname": "火山引擎"},
			"video": {
				"duration": 64000,
				"play_addr_h264": {"url_list": ["https://media.example.test/video.mp4"]}
			}
		}
	}`

	pageCalls := 0
	detailCalls := 0
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		switch req.URL.Hostname() {
		case "v.douyin.com":
			pageCalls++
			return &http.Response{
				StatusCode: http.StatusFound,
				Header:     http.Header{"Location": {finalURL}},
				Body:       io.NopCloser(strings.NewReader("")),
				Request:    req,
			}, nil
		case "www.iesdouyin.com":
			pageCalls++
			return &http.Response{
				StatusCode: http.StatusOK,
				Body:       io.NopCloser(strings.NewReader(routerHTML)),
				Request:    req,
			}, nil
		case "aweme.snssdk.com":
			detailCalls++
			if got := req.URL.Query().Get("aweme_id"); got != contentID {
				t.Fatalf("app detail aweme_id = %q, want %q", got, contentID)
			}
			return &http.Response{
				StatusCode: http.StatusOK,
				Body:       io.NopCloser(strings.NewReader(detailJSON)),
				Request:    req,
			}, nil
		default:
			t.Fatalf("unexpected request host = %q", req.URL.Hostname())
			return nil, nil
		}
	})}

	item, gotFinalURL, err := client.FetchItem(context.Background(), shortURL)
	if err != nil {
		t.Fatalf("FetchItem() error = %v", err)
	}
	if item.ID != contentID || item.Title != "Seedream 5.0 Pro" || item.Author != "火山引擎" {
		t.Fatalf("FetchItem() item = %#v", item)
	}
	if gotFinalURL != finalURL {
		t.Fatalf("FetchItem() final URL = %q, want %q", gotFinalURL, finalURL)
	}
	if pageCalls != 2 || detailCalls != 1 {
		t.Fatalf("request counts = page:%d detail:%d, want page:2 detail:1", pageCalls, detailCalls)
	}
}

func TestResolveFromItemAllowsProviderAttestedUnlistedPublicCDN(t *testing.T) {
	client := NewClient()
	goodCandidateProbed := false
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if strings.Contains(req.URL.Host, ":444") {
			t.Fatalf("unsafe non-standard port candidate should not be requested: %s", req.URL.String())
		}
		switch req.URL.Hostname() {
		case "new-douyin-cdn.example.com":
			goodCandidateProbed = true
		case "watermark.example.com":
			// Watermarked variants are retained only after the same safety probe.
		default:
			t.Fatalf("unexpected probe host = %q", req.URL.Host)
		}
		if req.Header.Get("Range") != "bytes=0-0" {
			t.Fatalf("range = %q, want bytes=0-0", req.Header.Get("Range"))
		}
		return &http.Response{
			StatusCode: http.StatusPartialContent,
			Header: http.Header{
				"Content-Type":  {"video/mp4"},
				"Content-Range": {"bytes 0-0/123456"},
			},
			Body: io.NopCloser(strings.NewReader("x")),
		}, nil
	})}
	item := Item{
		ID:    "7333333333333333333",
		Title: "trusted candidate",
		PlayURLCandidates: []PlayURL{
			{FormatID: "app_play_h264", URL: "https://new-douyin-cdn.example.com:444/bad.mp4"},
			{FormatID: "app_play_h264_backup", URL: "https://new-douyin-cdn.example.com/good.mp4"},
		},
		PlayURLList: []string{"https://watermark.example.com/playwm/video.mp4"},
	}

	got, errorsSeen, ok := client.resolveFromItem(context.Background(), item, "https://www.douyin.com/video/7333333333333333333")
	if !ok {
		t.Fatalf("resolveFromItem() failed, errors=%v", errorsSeen)
	}
	if got.MediaURL != "https://new-douyin-cdn.example.com/good.mp4" {
		t.Fatalf("MediaURL = %q", got.MediaURL)
	}
	if !goodCandidateProbed {
		t.Fatal("provider-attested public CDN candidate was not probed")
	}
	if got.FormatID != "app_play_h264_backup" {
		t.Fatalf("FormatID = %q", got.FormatID)
	}
	if got.FileSizeBytes != 123456 {
		t.Fatalf("FileSizeBytes = %d", got.FileSizeBytes)
	}
}

func TestMediaProbeAllowsDouyinPageMediaEndpoint(t *testing.T) {
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if req.URL.Hostname() != "www.douyin.com" {
			t.Fatalf("media host = %q", req.URL.Hostname())
		}
		return &http.Response{
			StatusCode: http.StatusPartialContent,
			Header:     http.Header{"Content-Type": {"video/mp4"}, "Content-Range": {"bytes 0-0/1024"}},
			Body:       io.NopCloser(strings.NewReader("x")),
		}, nil
	})}
	if _, err := client.probeMedia(context.Background(), "https://www.douyin.com/aweme/v1/play/?video_id=fixture", "https://www.douyin.com/video/7000000000000000001"); err != nil {
		t.Fatalf("probe Douyin media endpoint: %v", err)
	}
}

func TestMediaProbeAllowsSnssdkPlayback(t *testing.T) {
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if req.URL.Hostname() != "aweme.snssdk.com" {
			t.Fatalf("media host = %q", req.URL.Hostname())
		}
		return &http.Response{
			StatusCode: http.StatusPartialContent,
			Header:     http.Header{"Content-Type": {"video/mp4"}, "Content-Range": {"bytes 0-0/1024"}},
			Body:       io.NopCloser(strings.NewReader("x")),
		}, nil
	})}
	if _, err := client.probeMedia(context.Background(), "https://aweme.snssdk.com/aweme/v1/play/?video_id=fixture", "https://www.douyin.com/video/7000000000000000001"); err != nil {
		t.Fatalf("probe snssdk media endpoint: %v", err)
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (fn roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return fn(req)
}
