package xiaohongshu

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"vora-agent/content-resolver/internal/adapter"
)

func TestRawInt64RequiresStrictIntegerSyntax(t *testing.T) {
	tests := []struct {
		name  string
		raw   string
		want  int64
		valid bool
	}{
		{name: "quoted integer", raw: `"42"`, want: 42, valid: true},
		{name: "numeric JSON integer", raw: `42`, want: 42, valid: true},
		{name: "quoted negative integer", raw: `"-42"`, want: -42, valid: true},
		{name: "quoted decimal", raw: `"1.9"`},
		{name: "quoted exponent", raw: `"1e3"`},
		{name: "positive overflow", raw: `"9223372036854775808"`},
		{name: "negative overflow", raw: `"-9223372036854775809"`},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := rawInt64(json.RawMessage(tc.raw))
			if !tc.valid {
				if got != nil {
					t.Fatalf("rawInt64(%s) = %d, want nil", tc.raw, *got)
				}
				return
			}
			if got == nil || *got != tc.want {
				t.Fatalf("rawInt64(%s) = %#v, want %d", tc.raw, got, tc.want)
			}
		})
	}
}

func TestContentAdapterResolvesNativeImageNotesWithoutYTDLP(t *testing.T) {
	tests := []struct {
		name        string
		fixture     string
		contentID   string
		mediaCount  int
		positions   []int32
		widths      []int32
		fusedText   string
		zeroMetrics bool
	}{
		{name: "single image", fixture: "single_image.html", contentID: "65a000000000000001000001", mediaCount: 1, positions: []int32{0}, widths: []int32{1080}, fusedText: "单图标题\n单图正文\n旅行\n风景", zeroMetrics: true},
		{name: "multi image order", fixture: "multi_image.html", contentID: "65a000000000000001000002", mediaCount: 3, positions: []int32{0, 1, 2}, widths: []int32{1200, 1080, 900}, fusedText: "三图标题\n三图正文\n城市"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			client := nativeFixtureClient(t, tc.fixture, tc.contentID)
			content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{
				Platform: adapter.PlatformXiaohongshu,
				URL:      "https://www.xiaohongshu.com/explore/" + tc.contentID + "?" + "xsec_" + "token=private-sentinel",
			})
			if err != nil {
				t.Fatalf("Resolve() error = %v", err)
			}
			if content.Platform != adapter.PlatformXiaohongshu || content.PlatformContentID != tc.contentID || content.ContentKind != adapter.ContentKindImageNote || content.PrimaryMediaType != adapter.MediaTypeImage {
				t.Fatalf("content identity/type = %#v", content)
			}
			if len(content.Media) != tc.mediaCount || !reflect.DeepEqual(mediaPositions(content.Media), tc.positions) || !reflect.DeepEqual(mediaWidths(content.Media), tc.widths) {
				t.Fatalf("media count/order/width = %d/%v/%v", len(content.Media), mediaPositions(content.Media), mediaWidths(content.Media))
			}
			if content.Author == nil || content.Author.PlatformAuthorID == "" || content.Author.Nickname == "" || content.Author.ProfileURL != xhsProfileURL(content.Author.PlatformAuthorID) || content.Body == "" || len(content.Topics) == 0 || content.Metrics == nil {
				t.Fatalf("native metadata missing: %#v", content)
			}
			if content.FusedText != tc.fusedText || content.CanonicalURL != "https://www.xiaohongshu.com/explore/"+tc.contentID || content.PlatformExtra != nil {
				t.Fatalf("fused/canonical/extra = %q/%q/%#v", content.FusedText, content.CanonicalURL, content.PlatformExtra)
			}
			if content.ParseStatus != adapter.ParseStatusReady {
				t.Fatalf("parse status = %v, want ready", content.ParseStatus)
			}
			if tc.zeroMetrics && (content.Metrics.LikeCount == nil || *content.Metrics.LikeCount != 0 || content.Metrics.CommentCount == nil || *content.Metrics.CommentCount != 0 || content.Metrics.ShareCount == nil || *content.Metrics.ShareCount != 0 || content.Metrics.CollectCount == nil || *content.Metrics.CollectCount != 0 || containsWarning(content.Warnings, WarningMissingMetrics) || content.ParseStatus != adapter.ParseStatusReady) {
				t.Fatalf("explicit-zero fixture metrics = %#v warnings=%#v", content.Metrics, content.Warnings)
			}
			for _, media := range content.Media {
				if strings.Contains(media.MediaID, "http") || strings.ContainsAny(media.MediaID, "?#") || strings.Contains(media.MediaID, "private-sentinel") || strings.Contains(media.MediaID, "xsec") {
					t.Fatalf("sensitive or URL identity leaked: %q", media.MediaID)
				}
				if media.MimeType != "image/jpeg" || len(media.URLVariants) == 0 || media.URLVariants[0].MimeType != "image/jpeg" {
					t.Fatalf("probe content type not propagated: %#v", media)
				}
			}
		})
	}
}

func TestContentAdapterReportsUnavailableNoteWithoutVideoFallback(t *testing.T) {
	const noteID = "6a53e5ba000000001700b470"
	tests := []struct {
		name     string
		page     string
		finalURL string
	}{
		{
			name:     "redirected unavailable page",
			page:     `<html><script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{}}};</script></html>`,
			finalURL: "https://www.xiaohongshu.com/404/sec_example?error_code=300031",
		},
		{
			name:     "restricted note state",
			page:     `<html><script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + noteID + `":{"note":{}}},"serverRequestInfo":{"state":"fail","errorCode":-510014,"errMsg":"当前内容存在限制无法展示"}}};</script></html>`,
			finalURL: "https://www.xiaohongshu.com/discovery/item/" + noteID,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			client := NewClient()
			client.fetchPage = func(context.Context, string) ([]byte, string, error) {
				return []byte(tc.page), tc.finalURL, nil
			}
			client.runYTDLP = func(context.Context, string) ([]byte, error) {
				t.Fatal("unavailable note must not fall back to video extraction")
				return nil, nil
			}

			_, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{
				Platform: adapter.PlatformXiaohongshu,
				URL:      "https://www.xiaohongshu.com/discovery/item/" + noteID,
			})
			if !errors.Is(err, ErrContentUnavailable) {
				t.Fatalf("Resolve() error = %v, want ErrContentUnavailable", err)
			}
		})
	}
}

func TestLoadPageUsesDesktopBrowserUserAgentForNativeNoteState(t *testing.T) {
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: xhsRoundTripFunc(func(req *http.Request) (*http.Response, error) {
		userAgent := req.Header.Get("User-Agent")
		if !strings.Contains(userAgent, "Macintosh") || !strings.Contains(userAgent, "Chrome/") {
			t.Fatalf("User-Agent = %q, want desktop Chrome", userAgent)
		}
		return &http.Response{
			StatusCode: http.StatusOK,
			Header:     http.Header{"Content-Type": {"text/html"}},
			Body:       io.NopCloser(strings.NewReader(`<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{}}};</script>`)),
			Request:    req,
		}, nil
	})}

	if _, _, err := client.loadPage(context.Background(), "https://www.xiaohongshu.com/explore/65a000000000000001000001"); err != nil {
		t.Fatalf("loadPage() error = %v", err)
	}
}

type xhsRoundTripFunc func(*http.Request) (*http.Response, error)

func (fn xhsRoundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return fn(req)
}

func TestContentAdapterResolvesLivePairsAndPartialMotion(t *testing.T) {
	tests := []struct {
		name      string
		fixture   string
		contentID string
		roles     []adapter.MediaRole
		hasLive   bool
		partial   bool
	}{
		{name: "complete", fixture: "live_complete.html", contentID: "65a000000000000001000003", roles: []adapter.MediaRole{adapter.MediaRoleLiveStill, adapter.MediaRoleLiveMotion}, hasLive: true},
		{name: "current boolean schema", fixture: "live_current_schema.html", contentID: "6a56593700000000110105f9", roles: []adapter.MediaRole{adapter.MediaRoleLiveStill, adapter.MediaRoleLiveMotion}, hasLive: true},
		{name: "missing motion", fixture: "live_missing_motion.html", contentID: "65a000000000000001000004", roles: []adapter.MediaRole{adapter.MediaRoleLiveStill}, partial: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			content, err := NewContentAdapter(nativeFixtureClient(t, tc.fixture, tc.contentID)).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/" + tc.contentID})
			if err != nil {
				t.Fatalf("Resolve() error = %v", err)
			}
			if got := mediaRoles(content.Media); !reflect.DeepEqual(got, tc.roles) {
				t.Fatalf("roles = %v, want %v", got, tc.roles)
			}
			if content.HasLivePhoto != tc.hasLive || (content.ParseStatus == adapter.ParseStatusPartial) != tc.partial {
				t.Fatalf("live/partial = %v/%v", content.HasLivePhoto, content.ParseStatus)
			}
			if tc.hasLive && (content.Media[0].PairID == "" || content.Media[0].PairID != content.Media[1].PairID || content.Media[0].Position != content.Media[1].Position) {
				t.Fatalf("invalid live pair = %#v", content.Media)
			}
			if !containsWarning(content.Warnings, WarningMissingMetrics) {
				t.Fatalf("warnings = %v, want missing metrics", content.Warnings)
			}
			if tc.fixture == "live_complete.html" && (content.Metrics == nil || content.Metrics.LikeCount == nil || *content.Metrics.LikeCount != 0 || content.Metrics.CommentCount != nil || content.Metrics.ShareCount != nil || content.Metrics.CollectCount != nil || content.ParseStatus != adapter.ParseStatusReady) {
				t.Fatalf("partial fixture metrics = %#v warnings=%#v status=%v", content.Metrics, content.Warnings, content.ParseStatus)
			}
			if !tc.hasLive && !containsWarning(content.Warnings, WarningPartialLivePair) {
				t.Fatalf("warnings = %v, want partial live pair", content.Warnings)
			}
		})
	}
}

func TestContentAdapterTreatsFalseLivePhotoAsNormalImage(t *testing.T) {
	const contentID = "65a000000000000001000012"
	html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + contentID + `":{"note":{"noteId":"` + contentID + `","type":"normal","title":"title","desc":"body","user":{"userId":"u","nickname":"n"},"interactInfo":{"likedCount":1,"commentCount":2,"shareCount":3,"collectedCount":4},"imageList":[{"traceId":"normal","width":100,"height":200,"urlDefault":"https://media.example.test/normal.jpg","livePhoto":false}]}}}}};</script>`
	client := nativeHTMLClient(html)
	client.runYTDLP = func(context.Context, string) ([]byte, error) {
		t.Fatal("false livePhoto image must not invoke yt-dlp")
		return nil, errors.New("unexpected yt-dlp")
	}
	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/" + contentID})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	if len(content.Media) != 1 || content.Media[0].Role != adapter.MediaRolePrimary || content.HasLivePhoto || containsWarning(content.Warnings, WarningPartialLivePair) {
		t.Fatalf("false livePhoto result = %#v", content)
	}
}

func TestContentAdapterResolvesNativeVideoState(t *testing.T) {
	const contentID = "65a000000000000001000013"
	html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + contentID + `":{"note":{"noteId":"` + contentID + `","type":"video","title":"video","desc":"body","user":{"userId":"609108e2000000000101ea48","nickname":"n"},"interactInfo":{"likedCount":1,"commentCount":2,"shareCount":3,"collectedCount":4},"imageList":[{"traceId":"video-cover","width":720,"height":1280,"urlDefault":"https://media.example.test/cover.jpg"}],"video":{"consumer":{"originVideoKey":"origin/video/key"},"media":{"stream":{"h264":[{"masterUrl":"https://media.example.test/native.mp4","width":720,"height":1280,"duration":3100,"fps":30,"qualityType":"HD"}]}}}}}}}};</script>`
	client := nativeHTMLClient(html)
	client.runYTDLP = func(context.Context, string) ([]byte, error) {
		t.Fatal("native video stream must not invoke yt-dlp")
		return nil, errors.New("unexpected yt-dlp")
	}
	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/" + contentID})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	if content.ContentKind != adapter.ContentKindVideo || content.PrimaryMediaType != adapter.MediaTypeVideo || len(content.Media) != 2 || !reflect.DeepEqual(mediaRoles(content.Media), []adapter.MediaRole{adapter.MediaRoleCover, adapter.MediaRolePrimary}) || content.Media[1].DurationMS != 3100 || content.Media[1].MimeType != "video/mp4" {
		t.Fatalf("native video result = %#v", content)
	}
	if content.Author == nil || content.Author.ProfileURL != "https://www.xiaohongshu.com/user/profile/609108e2000000000101ea48" {
		t.Fatalf("native video author = %#v", content.Author)
	}
}

func TestContentAdapterKeepsVideoWhenCoverCannotBeVerified(t *testing.T) {
	const contentID = "65a000000000000001000026"
	html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + contentID + `":{"note":{"noteId":"` + contentID + `","type":"video","imageList":[{"traceId":"cover","urlDefault":"https://media.example.test/cover.jpg"}],"video":{"media":{"stream":{"h264":[{"masterUrl":"https://media.example.test/native.mp4"}]}}}}}}}};</script>`
	client := nativeHTMLClient(html)
	client.probeMedia = func(_ context.Context, mediaURL, _ string) (mediaProbe, error) {
		if strings.HasSuffix(mediaURL, ".jpg") {
			return mediaProbe{}, errors.New("cover unavailable")
		}
		return successfulProbe(context.Background(), mediaURL, "")
	}

	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/" + contentID})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	if !reflect.DeepEqual(mediaRoles(content.Media), []adapter.MediaRole{adapter.MediaRolePrimary}) || !containsWarning(content.Warnings, WarningCoverUnavailable) {
		t.Fatalf("video cover fallback = media:%#v warnings:%v", content.Media, content.Warnings)
	}
}

func TestContentAdapterFallsBackForVideoOrUnknownNativeStateWithoutMedia(t *testing.T) {
	tests := []struct {
		name     string
		noteType string
	}{
		{name: "explicit video", noteType: "video"},
		{name: "unknown classification"},
	}

	for index, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			contentID := fmt.Sprintf("65a00000000000000100003%d", index)
			html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + contentID + `":{"note":{"noteId":"` + contentID + `","type":"` + tc.noteType + `"}}}}};</script>`
			client := nativeHTMLClient(html)
			ytdlpCalls := 0
			client.runYTDLP = func(context.Context, string) ([]byte, error) {
				ytdlpCalls++
				return []byte(`{"id":"` + contentID + `","duration":1,"formats":[{"format_id":"h264","url":"https://media.example.test/fallback.mp4","vcodec":"h264"}]}`), nil
			}

			content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{
				URL: "https://www.xiaohongshu.com/explore/" + contentID,
			})
			if err != nil {
				t.Fatalf("Resolve() error = %v", err)
			}
			if ytdlpCalls != 1 || content.ContentKind != adapter.ContentKindVideo || len(content.Media) != 1 || content.ParseStatus != adapter.ParseStatusReady {
				t.Fatalf("fallback result = calls:%d content:%#v", ytdlpCalls, content)
			}
		})
	}
}

func TestContentAdapterPrioritizesImageListOverSyntheticVideo(t *testing.T) {
	const contentID = "65a000000000000001000014"
	html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + contentID + `":{"note":{"noteId":"` + contentID + `","type":"normal","title":"image note","desc":"body","user":{"userId":"u","nickname":"n"},"interactInfo":{"likedCount":1,"commentCount":2,"shareCount":3,"collectedCount":4},"imageList":[{"traceId":"original","width":100,"height":200,"urlDefault":"https://media.example.test/original.jpg"}],"video":{"media":{"stream":{"h264":[{"masterUrl":"https://media.example.test/synthetic-preview.mp4","width":720,"height":1280,"duration":3100}]}}}}}}}};</script>`
	client := nativeHTMLClient(html)
	var probed []string
	client.probeMedia = func(_ context.Context, mediaURL, _ string) (mediaProbe, error) {
		probed = append(probed, mediaURL)
		return successfulProbe(context.Background(), mediaURL, "")
	}
	client.runYTDLP = func(context.Context, string) ([]byte, error) {
		t.Fatal("native image note must not invoke yt-dlp")
		return nil, errors.New("unexpected yt-dlp")
	}
	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/" + contentID})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	if content.ContentKind != adapter.ContentKindImageNote || content.PrimaryMediaType != adapter.MediaTypeImage || len(content.Media) != 1 || !reflect.DeepEqual(probed, []string{"https://media.example.test/original.jpg"}) {
		t.Fatalf("image-note priority result = %#v, probes=%v", content, probed)
	}
}

func TestContentAdapterTreatsNormalStateAsImageNoteWithoutVideoFallback(t *testing.T) {
	tests := []struct {
		name       string
		videoState string
	}{
		{name: "empty image list"},
		{name: "synthetic top-level stream", videoState: `,"video":{"media":{"stream":{"h264":[{"masterUrl":"https://media.example.test/synthetic.mp4","width":720,"height":1280}]}}}`},
	}
	for index, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			contentID := fmt.Sprintf("65a00000000000000100002%d", index)
			html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + contentID + `":{"note":{"noteId":"` + contentID + `","type":"normal","imageList":[]` + tc.videoState + `}}}}};</script>`
			client := NewClient()
			client.fetchPage = func(context.Context, string) ([]byte, string, error) { return []byte(html), "", nil }
			ytdlpCalls := 0
			client.runYTDLP = func(context.Context, string) ([]byte, error) {
				ytdlpCalls++
				return []byte(`{"id":"fallback-video","duration":1,"formats":[{"format_id":"h264","url":"https://media.example.test/fallback.mp4","vcodec":"h264"}]}`), nil
			}
			probes := 0
			client.probeMedia = func(context.Context, string, string) (mediaProbe, error) {
				probes++
				return mediaProbe{ContentType: "video/mp4"}, nil
			}
			_, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{
				URL: "https://www.xiaohongshu.com/explore/" + contentID + "?xsec_token=private-sentinel",
			})
			if err == nil || ytdlpCalls != 0 || probes != 0 {
				t.Fatalf("normal-state classification: yt-dlp=%d probes=%d err=%v", ytdlpCalls, probes, err)
			}
			for _, sensitive := range []string{"private-sentinel", "xsec", "http", "media.example"} {
				if strings.Contains(strings.ToLower(err.Error()), strings.ToLower(sensitive)) {
					t.Fatalf("error leaked %q: %q", sensitive, err)
				}
			}
		})
	}
}

func TestContentAdapterAcceptsOctetStreamForNativeMedia(t *testing.T) {
	tests := []struct {
		name      string
		contentID string
		noteBody  string
		kind      adapter.ContentKind
		mediaType adapter.MediaType
	}{
		{
			name: "image", contentID: "65a000000000000001000022", kind: adapter.ContentKindImageNote, mediaType: adapter.MediaTypeImage,
			noteBody: `"type":"normal","imageList":[{"traceId":"octet-image","width":100,"height":200,"urlDefault":"https://media.example.test/native.bin"}]`,
		},
		{
			name: "video", contentID: "65a000000000000001000023", kind: adapter.ContentKindVideo, mediaType: adapter.MediaTypeVideo,
			noteBody: `"type":"video","video":{"media":{"stream":{"h264":[{"masterUrl":"https://media.example.test/native.bin","width":720,"height":1280}]}}}`,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + tc.contentID + `":{"note":{"noteId":"` + tc.contentID + `",` + tc.noteBody + `}}}}};</script>`
			client := NewClient()
			client.fetchPage = func(context.Context, string) ([]byte, string, error) { return []byte(html), "", nil }
			client.probeMedia = func(context.Context, string, string) (mediaProbe, error) {
				return mediaProbe{FileSizeBytes: 17, ContentType: "application/octet-stream"}, nil
			}
			ytdlpCalls := 0
			client.runYTDLP = func(context.Context, string) ([]byte, error) {
				ytdlpCalls++
				return nil, errors.New("unexpected yt-dlp fallback")
			}
			content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/" + tc.contentID})
			if err != nil {
				t.Fatalf("Resolve() error = %v", err)
			}
			if ytdlpCalls != 0 || content.ContentKind != tc.kind || content.PrimaryMediaType != tc.mediaType || len(content.Media) != 1 {
				t.Fatalf("native octet result = %#v, yt-dlp=%d", content, ytdlpCalls)
			}
			media := content.Media[0]
			if media.MimeType != "application/octet-stream" || media.Format != "" || len(media.URLVariants) != 1 || media.URLVariants[0].MimeType != "application/octet-stream" {
				t.Fatalf("native octet metadata = %#v", media)
			}
		})
	}
}

func TestContentAdapterUsesYTDLPOnlyForVideoFallback(t *testing.T) {
	tests := []struct {
		name    string
		payload string
		wantOK  bool
	}{
		{name: "video", wantOK: true, payload: `{"id":"65a000000000000001000005","title":"fallback video","webpage_url":"https://www.xiaohongshu.com/explore/65a000000000000001000005","duration":3.2,"formats":[{"format_id":"h264","url":"https://media.example.test/fallback.mp4","ext":"mp4","vcodec":"h264","width":720,"height":1280}]}`},
		{name: "duration plus video extension", wantOK: true, payload: `{"id":"65a000000000000001000005","duration":3.2,"formats":[{"format_id":"mp4","url":"https://media.example.test/fallback.mp4","ext":"mp4"}]}`},
		{name: "image-like payload", payload: `{"id":"65a000000000000001000006","title":"not proven video","formats":[{"format_id":"image","url":"https://media.example.test/fallback.jpg","ext":"jpg","vcodec":"none"}]}`},
		{name: "mp4 with explicit no video codec", payload: `{"id":"65a000000000000001000006","duration":3,"formats":[{"format_id":"audio","url":"https://media.example.test/fallback.mp4","ext":"mp4","vcodec":"none"}]}`},
		{name: "mp4 without codec or duration", payload: `{"id":"65a000000000000001000006","formats":[{"format_id":"ambiguous","url":"https://media.example.test/fallback.mp4","ext":"mp4"}]}`},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			client := NewClient()
			client.fetchPage = func(context.Context, string) ([]byte, string, error) {
				return []byte("<html>no note state</html>"), "https://www.xiaohongshu.com/explore/fallback", nil
			}
			client.runYTDLP = func(context.Context, string) ([]byte, error) { return []byte(tc.payload), nil }
			client.probeMedia = successfulProbe
			content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/65a000000000000001000005"})
			if tc.wantOK {
				if err != nil || content.ContentKind != adapter.ContentKindVideo || len(content.Media) != 1 || content.ParseStatus != adapter.ParseStatusReady {
					t.Fatalf("video fallback = %#v, err=%v", content, err)
				}
				if !containsWarning(content.Warnings, WarningCoverUnavailable) {
					t.Fatalf("video fallback warnings = %v, want cover unavailable", content.Warnings)
				}
				return
			}
			if err == nil {
				t.Fatalf("image-like yt-dlp payload unexpectedly succeeded: %#v", content)
			}
		})
	}
}

func TestContentAdapterUsesYTDLPThumbnailAndUploaderProfile(t *testing.T) {
	const contentID = "65a000000000000001000025"
	client := NewClient()
	client.fetchPage = func(context.Context, string) ([]byte, string, error) {
		return []byte("<html>no note state</html>"), "https://www.xiaohongshu.com/explore/" + contentID, nil
	}
	client.runYTDLP = func(context.Context, string) ([]byte, error) {
		return []byte(`{"id":"` + contentID + `","duration":3.2,"uploader":"author","uploader_id":"609108e2000000000101ea48","thumbnail":"https://media.example.test/cover.jpg","formats":[{"format_id":"h264","url":"https://media.example.test/fallback.mp4","ext":"mp4","vcodec":"h264","width":720,"height":1280}]}`), nil
	}
	client.probeMedia = successfulProbe

	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/" + contentID})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	if !reflect.DeepEqual(mediaRoles(content.Media), []adapter.MediaRole{adapter.MediaRoleCover, adapter.MediaRolePrimary}) {
		t.Fatalf("fallback media roles = %v", mediaRoles(content.Media))
	}
	if content.Author == nil || content.Author.ProfileURL != "https://www.xiaohongshu.com/user/profile/609108e2000000000101ea48" {
		t.Fatalf("fallback author = %#v", content.Author)
	}
}

func TestContentAdapterRejectsInvalidFallbackInputWithoutRunningYTDLP(t *testing.T) {
	client := NewClient()
	called := false
	client.runYTDLP = func(context.Context, string) ([]byte, error) { called = true; return nil, nil }
	_, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://evil.example.test/path?xsec_token=private"})
	if err == nil || called || strings.Contains(err.Error(), "evil.example") || strings.Contains(err.Error(), "private") {
		t.Fatalf("invalid fallback result: called=%v err=%v", called, err)
	}
}

func TestContentAdapterUsesShortLinkFinalURLToSelectNativeNote(t *testing.T) {
	const (
		targetID = "65a000000000000001000008"
		shortURL = "https://xhslink.cn/o/short-code?xsec_token=private-sentinel"
		wrongID  = "65a000000000000001000009"
	)
	html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + wrongID + `":{"note":{"noteId":"` + wrongID + `","type":"normal","imageList":[{"traceId":"wrong","urlDefault":"https://media.example.test/wrong.jpg"}]}},"` + targetID + `":{"note":{"noteId":"` + targetID + `","type":"normal","title":"target","desc":"body","user":{"userId":"u","nickname":"n"},"interactInfo":{"likedCount":1,"commentCount":2,"shareCount":3,"collectedCount":4},"imageList":[{"traceId":"target","width":100,"height":200,"urlDefault":"https://media.example.test/target.jpg"}]}}}}};</script>`
	client := NewClient()
	client.fetchPage = func(_ context.Context, gotURL string) ([]byte, string, error) {
		if gotURL != shortURL {
			t.Fatalf("fetch URL = %q, want Input.URL", gotURL)
		}
		return []byte(html), "https://www.xiaohongshu.com/explore/" + targetID + "?xsec_source=redirect", nil
	}
	client.runYTDLP = func(context.Context, string) ([]byte, error) {
		t.Fatal("short-link native note must not invoke yt-dlp")
		return nil, errors.New("unexpected yt-dlp")
	}
	client.probeMedia = successfulProbe

	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{
		URL: shortURL, CanonicalURL: "https://www.xiaohongshu.com/explore/" + wrongID,
	})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	if content.PlatformContentID != targetID || content.CanonicalURL != "https://www.xiaohongshu.com/explore/"+targetID {
		t.Fatalf("selected content = %q/%q", content.PlatformContentID, content.CanonicalURL)
	}
}

func TestParseNativeNoteRejectsSingletonThatMismatchesDirectURL(t *testing.T) {
	const (
		expectedID = "65a000000000000001000015"
		wrongID    = "65a000000000000001000016"
	)
	html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + wrongID + `":{"note":{"noteId":"` + wrongID + `","imageList":[{"urlDefault":"https://media.example.test/wrong.jpg"}]}}}}};</script>`
	if note, err := parseNativeNote([]byte(html), expectedID); err == nil {
		t.Fatalf("mismatched singleton unexpectedly selected: %#v", note)
	}
}

func TestGeneratedLiveMotionMediaIDIsStableAndContentScoped(t *testing.T) {
	first := stableXHSMediaID("content-a", "", 0, adapter.MediaTypeVideo, adapter.MediaRoleLiveMotion)
	if again := stableXHSMediaID("content-a", "", 0, adapter.MediaTypeVideo, adapter.MediaRoleLiveMotion); again != first {
		t.Fatalf("generated media ID changed: %q != %q", again, first)
	}
	second := stableXHSMediaID("content-b", "", 0, adapter.MediaTypeVideo, adapter.MediaRoleLiveMotion)
	if first == second || strings.Contains(first, "http") || strings.ContainsAny(first, "?#") {
		t.Fatalf("generated media IDs are not content-scoped/safe: %q/%q", first, second)
	}
}

func TestNativeMediaNetworkSafetyRunsBeforeProbe(t *testing.T) {
	const contentID = "65a000000000000001000010"
	html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + contentID + `":{"note":{"noteId":"` + contentID + `","type":"normal","imageList":[{"traceId":"blocked","urlDefault":"http://127.0.0.1/private.jpg"}]}}}}};</script>`
	client := NewClient()
	client.fetchPage = func(context.Context, string) ([]byte, string, error) { return []byte(html), "", nil }
	probes := 0
	client.probeMedia = func(context.Context, string, string) (mediaProbe, error) { probes++; return mediaProbe{}, nil }
	_, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/" + contentID})
	if err == nil || probes != 0 || strings.Contains(err.Error(), "evil.invalid") || strings.Contains(err.Error(), "private") {
		t.Fatalf("network safety result: probes=%d err=%v", probes, err)
	}
}

func TestPartialNativeMetricsAddsWarning(t *testing.T) {
	note := xhsNote{
		NoteID: "65a000000000000001000011", Title: "title", Description: "body",
		User:         xhsUser{UserID: "u", Nickname: "n"},
		InteractInfo: xhsInteractInfo{LikedCount: []byte("1"), CommentCount: []byte("2"), ShareCount: []byte("3")},
	}
	content, err := nativeContentMetadata(note)
	if err != nil {
		t.Fatalf("nativeContentMetadata() error = %v", err)
	}
	content = finalizeContent(content)
	if content.Metrics == nil || content.Metrics.CollectCount != nil || !containsWarning(content.Warnings, WarningMissingMetrics) || content.ParseStatus != adapter.ParseStatusReady {
		t.Fatalf("partial metrics policy = %#v", content)
	}
}

func TestFinalizeContentMetricsPolicy(t *testing.T) {
	zero := int64(0)
	complete := finalizeContent(adapter.ResolvedContent{
		Platform: adapter.PlatformXiaohongshu,
		Metrics:  &adapter.ContentMetrics{LikeCount: &zero, CommentCount: &zero, ShareCount: &zero, CollectCount: &zero},
	})
	if complete.ParseStatus != adapter.ParseStatusReady || containsWarning(complete.Warnings, WarningMissingMetrics) {
		t.Fatalf("explicit zero metrics policy = %#v", complete)
	}

	negative := int64(-1)
	invalid := finalizeContent(adapter.ResolvedContent{
		Platform:    adapter.PlatformXiaohongshu,
		ParseStatus: adapter.ParseStatusReady,
		Metrics:     &adapter.ContentMetrics{LikeCount: &negative},
	})
	if invalid.Metrics != nil || invalid.ParseStatus != adapter.ParseStatusReady || !containsWarning(invalid.Warnings, adapter.WarningInvalidMetrics) {
		t.Fatalf("invalid metrics policy = %#v", invalid)
	}
}

func TestHTTPClientForDomainsRejectsRedirectLimitAndHost(t *testing.T) {
	client := NewClient().httpClientForDomains(defaultPageDomains)
	req, err := http.NewRequest(http.MethodGet, "https://www.xiaohongshu.com/explore/id", nil)
	if err != nil {
		t.Fatal(err)
	}
	via := make([]*http.Request, 5)
	if err := client.CheckRedirect(req, via); err == nil {
		t.Fatal("redirect limit unexpectedly accepted")
	}
	badReq, err := http.NewRequest(http.MethodGet, "https://evil.example.test/path", nil)
	if err != nil {
		t.Fatal(err)
	}
	if err := client.CheckRedirect(badReq, nil); err == nil {
		t.Fatal("redirect host unexpectedly accepted")
	}
}

func TestContentAdapterRejectsMoreThanFiftyLogicalMediaBeforeProbe(t *testing.T) {
	images := make([]string, 0, 51)
	for i := 0; i < 51; i++ {
		images = append(images, fmt.Sprintf(`{"traceId":"image-%d","width":100,"height":100,"urlDefault":"https://media.example.test/%d.jpg"}`, i, i))
	}
	html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"65a000000000000001000007":{"note":{"noteId":"65a000000000000001000007","type":"normal","imageList":[` + strings.Join(images, ",") + `]}}}}};</script>`
	client := NewClient()
	client.fetchPage = func(context.Context, string) ([]byte, string, error) {
		return []byte(html), "https://www.xiaohongshu.com/explore/65a000000000000001000007", nil
	}
	probes := 0
	client.probeMedia = func(context.Context, string, string) (mediaProbe, error) { probes++; return mediaProbe{}, nil }
	_, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/65a000000000000001000007"})
	if err == nil || !strings.Contains(err.Error(), "too many media") || probes != 0 {
		t.Fatalf("limit result: probes=%d err=%v", probes, err)
	}
}

func nativeFixtureClient(t *testing.T, fixture, contentID string) *Client {
	t.Helper()
	payload, err := os.ReadFile(filepath.Join("testdata", fixture))
	if err != nil {
		t.Fatalf("read fixture: %v", err)
	}
	client := NewClient()
	client.fetchPage = func(context.Context, string) ([]byte, string, error) {
		return payload, "https://www.xiaohongshu.com/explore/" + contentID + "?xsec_source=test", nil
	}
	client.runYTDLP = func(context.Context, string) ([]byte, error) {
		t.Fatal("native image note must not invoke yt-dlp")
		return nil, errors.New("unexpected yt-dlp")
	}
	client.probeMedia = successfulProbe
	return client
}

func nativeHTMLClient(html string) *Client {
	client := NewClient()
	client.fetchPage = func(context.Context, string) ([]byte, string, error) { return []byte(html), "", nil }
	client.probeMedia = successfulProbe
	return client
}

func successfulProbe(_ context.Context, mediaURL, _ string) (mediaProbe, error) {
	contentType := "video/mp4"
	if strings.HasSuffix(mediaURL, ".jpg") {
		contentType = "image/jpeg"
	}
	return mediaProbe{FileSizeBytes: 1024, ContentType: contentType}, nil
}

func mediaPositions(media []adapter.ContentMedia) []int32 {
	out := make([]int32, 0, len(media))
	for _, item := range media {
		out = append(out, item.Position)
	}
	return out
}

func mediaWidths(media []adapter.ContentMedia) []int32 {
	out := make([]int32, 0, len(media))
	for _, item := range media {
		out = append(out, item.Width)
	}
	return out
}

func mediaRoles(media []adapter.ContentMedia) []adapter.MediaRole {
	out := make([]adapter.MediaRole, 0, len(media))
	for _, item := range media {
		out = append(out, item.Role)
	}
	return out
}

func containsWarning(values []string, target string) bool {
	for _, value := range values {
		if value == target {
			return true
		}
	}
	return false
}

func TestParseMobileNotePage(t *testing.T) {
	page, err := os.ReadFile("testdata/mobile_video.html")
	if err != nil {
		t.Fatal(err)
	}
	note, err := parseNativeNote(page, "6a2ff728000000001603f9a3")
	if err != nil {
		t.Fatal(err)
	}
	if note.Type != "video" || note.Title == "" || note.User.Nickname == "" || !noteHasNativeVideo(note) {
		t.Fatalf("unexpected note: %+v", note)
	}
	if streams := note.Video.Media.Stream["h264"]; len(streams) == 0 || streams[0].MasterURL == "" {
		t.Fatalf("h264 stream missing: %+v", note.Video.Media.Stream)
	}
	if _, err := parseNativeNote(page, "000000000000000000000000"); err == nil {
		t.Fatal("mobile note with a different id must not match")
	}
}

func TestNormalizeMobileImages(t *testing.T) {
	var note xhsNote
	payload := `{"noteId":"n1","type":"normal","imageList":[{"width":1080,"height":1440,"infoList":[{"imageScene":"WB_PRV","url":"https://a/prv.jpg"},{"imageScene":"WB_DFT","url":"https://a/dft.jpg"}]}]}`
	if err := json.Unmarshal([]byte(payload), &note); err != nil {
		t.Fatal(err)
	}
	note = normalizeMobileNote(note)
	if note.Images[0].URLDefault != "https://a/dft.jpg" || note.Images[0].URLPre != "https://a/prv.jpg" {
		t.Fatalf("images = %+v", note.Images[0])
	}
}

func TestLoginRedirectDetection(t *testing.T) {
	if !xhsLoginPageURL("https://www.xiaohongshu.com/login?redirectPath=x") || xhsLoginPageURL("https://www.xiaohongshu.com/discovery/item/abc") {
		t.Fatal("login page detection wrong")
	}
}

func TestOriginalFileKeysPreferredOverWatermarkedStyles(t *testing.T) {
	image := xhsImage{URLDefault: "http://sns-webpic-qc.xhscdn.com/202611271325/776ce176e8e2ea2012c91856512e9e0f/1040g2sg321eh4530nakg5qh04fg214003uog7u8!h5_1080jpg"}
	candidates := imageCandidatesFromState(image)
	if len(candidates) < 2 || candidates[0].URL != "https://sns-img-bd.xhscdn.com/1040g2sg321eh4530nakg5qh04fg214003uog7u8" || candidates[0].Watermarked == nil || *candidates[0].Watermarked {
		t.Fatalf("original image candidate = %+v", candidates)
	}
	if got := xhsImageFileKey(xhsImage{FileID: "spectrum/1040g0k031abc0000000000"}); got != "spectrum/1040g0k031abc0000000000" {
		t.Fatalf("fileId key = %q", got)
	}
	if got := xhsImageFileKey(xhsImage{URLDefault: "https://evil.example/202611271325/776ce176e8e2ea2012c91856512e9e0f/key1234567890!x"}); got != "" {
		t.Fatalf("non-xhscdn url must not produce a key: %q", got)
	}
	if got := xhsSafeFileKey("../../etc/passwd"); got != "" {
		t.Fatalf("unsafe key accepted: %q", got)
	}
}
