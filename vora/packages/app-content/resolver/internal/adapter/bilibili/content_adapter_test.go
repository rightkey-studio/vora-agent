package bilibili

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
	"time"

	"vora-agent/content-resolver/internal/adapter"
	safeclient "vora-agent/content-resolver/internal/client"
)

var _ adapter.ContentResolver = (*ContentAdapter)(nil)

func TestContentAdapterResolvesVideoOnlyContent(t *testing.T) {
	client := NewClient()
	playRequests := 0
	client.httpClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if req.Header.Get("Cookie") != "" || req.Header.Get("Authorization") != "" {
			t.Fatalf("unexpected credentials on %s", req.URL.Path)
		}
		switch req.URL.Path {
		case "/x/web-interface/view":
			return bilibiliJSONFixtureResponse(t, "view_complete_zero.json")
		case "/x/player/playurl":
			if got := req.URL.Query().Get("cid"); got != "222" {
				t.Fatalf("cid = %q, want 222", got)
			}
			qn := req.URL.Query().Get("qn")
			playRequests++
			return jsonResponse(fmt.Sprintf(`{
				"code": 0,
				"data": {"durl": [{"url": "https://cdn.bilivideo.com/media/%s.webm?token=rotating-%d", "size": 654321}]}
			}`, qn, playRequests))
		case "/bfs/archive/cover.jpg":
			return &http.Response{
				StatusCode: http.StatusPartialContent,
				Header: http.Header{
					"Content-Type":  {"image/jpeg"},
					"Content-Range": {"bytes 0-0/2048"},
				},
				Body: io.NopCloser(strings.NewReader("x")),
			}, nil
		default:
			if !strings.HasPrefix(req.URL.Path, "/media/") {
				t.Fatalf("unexpected path %s", req.URL.Path)
			}
			if req.Header.Get("Range") != "bytes=0-0" {
				t.Fatalf("range = %q, want bytes=0-0", req.Header.Get("Range"))
			}
			return &http.Response{
				StatusCode: http.StatusPartialContent,
				Header: http.Header{
					"Content-Type":  {"video/webm; charset=binary"},
					"Content-Range": {"bytes 0-0/654321"},
				},
				Body: io.NopCloser(strings.NewReader("x")),
			}, nil
		}
	})}

	contentAdapter := NewContentAdapter(client)
	input := adapter.Input{
		Platform: adapter.PlatformBilibili,
		URL:      "https://www.bilibili.com/video/BV1ziEr6eErG/?p=2&share_source=copy_link&token=sensitive-query",
	}
	first, err := contentAdapter.Resolve(context.Background(), input)
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	second, err := contentAdapter.Resolve(context.Background(), input)
	if err != nil {
		t.Fatalf("second Resolve() error = %v", err)
	}

	if first.Platform != adapter.PlatformBilibili || first.PlatformContentID != "BV1ziEr6eErG" {
		t.Fatalf("platform/id = %q/%q", first.Platform, first.PlatformContentID)
	}
	if first.CanonicalURL != "https://www.bilibili.com/video/BV1ziEr6eErG/?p=2" {
		t.Fatalf("CanonicalURL = %q", first.CanonicalURL)
	}
	if strings.Contains(first.CanonicalURL, "sensitive-query") || strings.Contains(first.CanonicalURL, "share_source") {
		t.Fatalf("CanonicalURL leaked input query: %q", first.CanonicalURL)
	}
	if first.ContentKind != adapter.ContentKindVideo || first.PrimaryMediaType != adapter.MediaTypeVideo || first.HasLivePhoto {
		t.Fatalf("unexpected content classification: %#v", first)
	}
	if first.Title != "sanitized title" || first.Body != "sanitized body" || first.FusedText != "sanitized title\nsanitized body" {
		t.Fatalf("unexpected text fields: title=%q body=%q fused=%q", first.Title, first.Body, first.FusedText)
	}
	if first.PublishedAt != 1710000000 || first.ParseStatus != adapter.ParseStatusReady {
		t.Fatalf("published/status = %d/%d", first.PublishedAt, first.ParseStatus)
	}
	if first.Author == nil || first.Author.PlatformAuthorID != "42" || first.Author.Nickname != "sanitized author" || first.Author.AvatarURL == "" {
		t.Fatalf("Author = %#v", first.Author)
	}
	if first.Author.ProfileURL != "https://space.bilibili.com/42" {
		t.Fatalf("ProfileURL = %q", first.Author.ProfileURL)
	}
	if first.Metrics == nil {
		t.Fatalf("Metrics = %#v", first.Metrics)
	}
	coinCount, coinOK := first.Metrics.PlatformMetrics[adapter.PlatformMetricCoinCount]
	danmakuCount, danmakuOK := first.Metrics.PlatformMetrics[adapter.PlatformMetricDanmakuCount]
	if value(first.Metrics.ViewCount) != 0 || value(first.Metrics.LikeCount) != 0 || value(first.Metrics.CommentCount) != 0 || value(first.Metrics.ShareCount) != 0 || value(first.Metrics.CollectCount) != 0 || !coinOK || coinCount != 0 || !danmakuOK || danmakuCount != 0 {
		t.Fatalf("Metrics = %#v, coin=%d/%v danmaku=%d/%v", first.Metrics, coinCount, coinOK, danmakuCount, danmakuOK)
	}
	for _, warning := range first.Warnings {
		if warning == WarningMissingMetrics {
			t.Fatalf("explicit-zero metrics warnings = %#v", first.Warnings)
		}
	}
	if len(first.Media) != 2 {
		t.Fatalf("Media len = %d, want cover and primary", len(first.Media))
	}
	cover := first.Media[0]
	if cover.MediaID != "bilibili:BV1ziEr6eErG:image:cover" || cover.Position != 0 || cover.MediaType != adapter.MediaTypeImage || cover.Role != adapter.MediaRoleCover {
		t.Fatalf("unexpected cover media: %#v", cover)
	}
	if len(cover.URLVariants) != 1 || cover.URLVariants[0].VariantID != cover.MediaID+":variant:view-pic" || cover.URLVariants[0].Source != "bilibili_view_pic" || cover.URLVariants[0].Quality != "PLATFORM_COVER" {
		t.Fatalf("unexpected cover variant: %#v", cover.URLVariants)
	}
	if cover.URLVariants[0].Filename != "bilibili_BV1ziEr6eErG_cover.jpg" {
		t.Fatalf("cover filename = %q", cover.URLVariants[0].Filename)
	}
	media := first.Media[1]
	if media.MediaID != "bilibili:BV1ziEr6eErG:cid:222:video:primary" || media.Position != 0 || media.MediaType != adapter.MediaTypeVideo || media.Role != adapter.MediaRolePrimary || media.PairID != "" {
		t.Fatalf("unexpected primary media: %#v", media)
	}
	if media.MimeType != "video/webm" || media.Format != "webm" || media.DurationMS != 920000 {
		t.Fatalf("unexpected media metadata: %#v", media)
	}
	if len(media.URLVariants) != len(bilibiliQualityLevels) {
		t.Fatalf("URLVariants len = %d, want %d", len(media.URLVariants), len(bilibiliQualityLevels))
	}
	wantVariantIDs := []string{
		media.MediaID + ":qn:80",
		media.MediaID + ":qn:64",
		media.MediaID + ":qn:32",
		media.MediaID + ":qn:16",
	}
	gotVariantIDs := make([]string, 0, len(media.URLVariants))
	secondVariantIDs := make([]string, 0, len(second.Media[1].URLVariants))
	deliveryGroups := make(map[string]string)
	for index, variant := range media.URLVariants {
		gotVariantIDs = append(gotVariantIDs, variant.VariantID)
		secondVariantIDs = append(secondVariantIDs, second.Media[1].URLVariants[index].VariantID)
		if variant.MimeType != "video/webm" || variant.FormatID == "" || variant.FileSizeBytes != 654321 {
			t.Fatalf("variant[%d] = %#v", index, variant)
		}
		if strings.Contains(variant.VariantID, "token=") || strings.Contains(variant.VariantID, "rotating-") {
			t.Fatalf("variant id contains volatile URL data: %q", variant.VariantID)
		}
		if variant.DeliveryGroupID == "" || strings.Contains(variant.DeliveryGroupID, "bilivideo.com") || strings.Contains(variant.DeliveryGroupID, "?") {
			t.Fatalf("unsafe delivery group id: %q", variant.DeliveryGroupID)
		}
		if previous, ok := deliveryGroups[variant.DeliveryGroupID]; ok && previous != variant.FormatID {
			t.Fatalf("different renditions %q and %q share delivery group %q", previous, variant.FormatID, variant.DeliveryGroupID)
		}
		deliveryGroups[variant.DeliveryGroupID] = variant.FormatID
	}
	if len(deliveryGroups) != len(bilibiliQualityLevels) {
		t.Fatalf("delivery groups = %#v, want one per qn", deliveryGroups)
	}
	if !reflect.DeepEqual(gotVariantIDs, wantVariantIDs) {
		t.Fatalf("variant IDs = %#v, want %#v", gotVariantIDs, wantVariantIDs)
	}
	if !reflect.DeepEqual(gotVariantIDs, secondVariantIDs) || first.Media[1].MediaID != second.Media[1].MediaID || first.Media[0].MediaID != second.Media[0].MediaID {
		t.Fatalf("stable IDs changed after URL rotation: first=%#v second=%#v", gotVariantIDs, secondVariantIDs)
	}
}

func TestContentAdapterKeepsPrimaryWhenCoverProbeFails(t *testing.T) {
	client := NewClient()
	client.httpClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		switch req.URL.Path {
		case "/x/web-interface/view":
			return bilibiliJSONFixtureResponse(t, "view_complete_zero.json")
		case "/x/player/playurl":
			return jsonResponse(`{
				"code": 0,
				"data": {"durl": [{"url": "https://cdn.bilivideo.com/media/video.mp4"}]}
			}`)
		case "/bfs/archive/cover.jpg":
			return &http.Response{StatusCode: http.StatusNotFound, Body: io.NopCloser(strings.NewReader(""))}, nil
		case "/media/video.mp4":
			return &http.Response{
				StatusCode: http.StatusPartialContent,
				Header: http.Header{
					"Content-Type":  {"video/mp4"},
					"Content-Range": {"bytes 0-0/1024"},
				},
				Body: io.NopCloser(strings.NewReader("x")),
			}, nil
		default:
			t.Fatalf("unexpected path %s", req.URL.Path)
			return nil, nil
		}
	})}

	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.bilibili.com/video/BV1ziEr6eErG/"})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	if len(content.Media) != 1 || content.Media[0].MediaType != adapter.MediaTypeVideo || content.Media[0].Role != adapter.MediaRolePrimary {
		t.Fatalf("Media = %#v, want primary video only", content.Media)
	}
	if !reflect.DeepEqual(content.Warnings, []string{"cover_unavailable"}) {
		t.Fatalf("Warnings = %#v, want cover_unavailable", content.Warnings)
	}
	if content.ParseStatus != adapter.ParseStatusReady {
		t.Fatalf("ParseStatus = %v, want ready", content.ParseStatus)
	}
}

func TestContentAdapterOffersOnlyTheQualitiesThePlatformServes(t *testing.T) {
	served := map[string]string{"80": "64", "64": "64", "32": "16", "16": "16"}
	client := mirrorContentClient(t, func(qn string) string {
		return fmt.Sprintf(`{"code": 0, "data": {"quality": %s, "durl": [{"url": "https://cdn.bilivideo.com/media/%s.mp4"}]}}`, served[qn], served[qn])
	})
	client.probeMedia = func(context.Context, string, string) (safeclient.MediaProbe, error) {
		return safeclient.MediaProbe{FileSizeBytes: 2048, ContentType: "video/mp4"}, nil
	}
	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.bilibili.com/video/BV1ziEr6eErG"})
	if err != nil {
		t.Fatal(err)
	}
	media := content.Media[len(content.Media)-1]
	got := make([]string, 0, len(media.URLVariants))
	for _, variant := range media.URLVariants {
		got = append(got, variant.Quality)
	}
	if want := []string{"720p", "360p"}; !reflect.DeepEqual(got, want) {
		t.Fatalf("qualities = %#v, want %#v", got, want)
	}
	if media.Quality != "720p" {
		t.Fatalf("default quality = %q, want the best one served", media.Quality)
	}
}

func TestSelectPageKeepsThePartsOwnDuration(t *testing.T) {
	pages := []pageData{{CID: 1, Page: 1, Duration: 384}, {CID: 2, Page: 2, Duration: 387}}
	for link, want := range map[string]pageData{
		"https://www.bilibili.com/video/BV1ziEr6eErG":     pages[0],
		"https://www.bilibili.com/video/BV1ziEr6eErG?p=2": pages[1],
	} {
		if got, err := selectPage(link, pages); err != nil || got != want {
			t.Fatalf("%s: page = %#v, %v, want %#v", link, got, err, want)
		}
	}
}

func TestContentMetricsExplicitZeroIsComplete(t *testing.T) {
	zero := int64(0)
	metrics := contentMetrics(statData{
		View: &zero, Like: &zero, Reply: &zero, Share: &zero, Favorite: &zero, Coin: &zero, Danmaku: &zero,
	})
	if metrics == nil || metrics.ViewCount == nil || metrics.PlatformMetrics[adapter.PlatformMetricCoinCount] != 0 || metrics.PlatformMetrics[adapter.PlatformMetricDanmakuCount] != 0 {
		t.Fatalf("contentMetrics() = %#v", metrics)
	}
	if contentMetricsIncomplete(statData{View: &zero, Like: &zero, Reply: &zero, Share: &zero, Favorite: &zero, Coin: &zero, Danmaku: &zero}) {
		t.Fatal("explicit zero metrics were treated as incomplete")
	}
}

func TestContentAdapterPreservesBilibiliMirrorsWithStableIDs(t *testing.T) {
	playRequests := 0
	client := mirrorContentClient(t, func(qn string) string {
		if qn != "80" {
			return `{"code": -404}`
		}
		playRequests++
		backups := []string{"backup-a", "backup-b"}
		if playRequests%2 == 0 {
			backups[0], backups[1] = backups[1], backups[0]
		}
		return fmt.Sprintf(`{
			"code": 0,
			"data": {"durl": [{
				"url": "https://media.example.test/primary.mp4?token=primary-%d",
				"backup_url": [
					"https://media.example.test/%s.mp4?token=backup-%d",
					"https://media.example.test/%s.mp4?token=backup-%d"
				],
				"size": 2048
			}]}
		}`, playRequests, backups[0], playRequests, backups[1], playRequests)
	})
	client.probeMedia = func(context.Context, string, string) (safeclient.MediaProbe, error) {
		return safeclient.MediaProbe{FileSizeBytes: 2048, ContentType: "video/mp4"}, nil
	}

	contentAdapter := NewContentAdapter(client)
	input := adapter.Input{URL: "https://www.bilibili.com/video/BV1ziEr6eErG/"}
	first, err := contentAdapter.Resolve(context.Background(), input)
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	second, err := contentAdapter.Resolve(context.Background(), input)
	if err != nil {
		t.Fatalf("second Resolve() error = %v", err)
	}

	firstVariants := first.Media[0].URLVariants
	secondVariants := second.Media[0].URLVariants
	if len(firstVariants) != 3 || len(secondVariants) != 3 {
		t.Fatalf("mirror counts = %d/%d, want 3/3", len(firstVariants), len(secondVariants))
	}
	firstIDs := make([]string, 0, len(firstVariants))
	secondIDs := make([]string, 0, len(secondVariants))
	for index := range firstVariants {
		firstIDs = append(firstIDs, firstVariants[index].VariantID)
		secondIDs = append(secondIDs, secondVariants[index].VariantID)
		if strings.Contains(firstVariants[index].VariantID, "token=") || strings.Contains(firstVariants[index].VariantID, "primary-") || strings.Contains(firstVariants[index].VariantID, "backup-") {
			t.Fatalf("variant ID contains URL data: %q", firstVariants[index].VariantID)
		}
		if firstVariants[index].DeliveryGroupID == "" || firstVariants[index].DeliveryGroupID != firstVariants[0].DeliveryGroupID {
			t.Fatalf("mirror delivery groups = %#v", firstVariants)
		}
	}
	wantIDs := []string{
		first.Media[0].MediaID + ":qn:80",
		first.Media[0].MediaID + ":qn:80:backup:0",
		first.Media[0].MediaID + ":qn:80:backup:1",
	}
	if !reflect.DeepEqual(firstIDs, wantIDs) || !reflect.DeepEqual(firstIDs, secondIDs) {
		t.Fatalf("stable mirror IDs = first:%#v second:%#v want:%#v", firstIDs, secondIDs, wantIDs)
	}
}

func TestContentAdapterSortsOnlyEquivalentBilibiliMirrorsByProbeRoute(t *testing.T) {
	client := mirrorContentClient(t, func(qn string) string {
		if qn != "80" {
			return `{"code": -404}`
		}
		return `{
			"code": 0,
			"data": {"durl": [{
				"url": "https://media.example.test/primary.mp4",
				"backup_url": [
					"https://media.example.test/backup-fast.mp4",
					"https://media.example.test/backup-redirect.mp4"
				]
			}]}
		}`
	})
	client.probeMedia = func(_ context.Context, mediaURL, _ string) (safeclient.MediaProbe, error) {
		switch {
		case strings.Contains(mediaURL, "backup-fast"):
			return safeclient.MediaProbe{ContentType: "video/mp4", Duration: 10 * time.Millisecond}, nil
		case strings.Contains(mediaURL, "backup-redirect"):
			return safeclient.MediaProbe{ContentType: "video/mp4", RedirectCount: 1, Duration: time.Millisecond}, nil
		default:
			return safeclient.MediaProbe{ContentType: "video/mp4", Duration: 30 * time.Millisecond}, nil
		}
	}

	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.bilibili.com/video/BV1ziEr6eErG/"})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	variants := content.Media[0].URLVariants
	got := []string{variants[0].URL, variants[1].URL, variants[2].URL}
	want := []string{
		"https://media.example.test/backup-fast.mp4",
		"https://media.example.test/primary.mp4",
		"https://media.example.test/backup-redirect.mp4",
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("sorted URLs = %#v, want %#v", got, want)
	}
	if !variants[0].IsPrimary || variants[1].IsPrimary || variants[2].IsPrimary {
		t.Fatalf("primary flags = %#v", variants)
	}
}

func TestContentAdapterKeepsBilibiliDurlItemsInSeparateDeliveryGroups(t *testing.T) {
	client := mirrorContentClient(t, func(qn string) string {
		if qn != "80" {
			return `{"code": -404}`
		}
		return `{
			"code": 0,
			"data": {"durl": [
				{
					"url": "https://media.example.test/item-0-primary.mp4",
					"backup_url": ["https://media.example.test/item-0-backup.mp4"]
				},
				{
					"url": "https://media.example.test/item-1-primary.mp4",
					"backup_url": ["https://media.example.test/item-1-backup.mp4"]
				}
			]}
		}`
	})
	client.probeMedia = func(_ context.Context, mediaURL, _ string) (safeclient.MediaProbe, error) {
		durations := map[string]time.Duration{
			"/item-0-primary.mp4": 30 * time.Millisecond,
			"/item-0-backup.mp4":  20 * time.Millisecond,
			"/item-1-primary.mp4": time.Millisecond,
			"/item-1-backup.mp4":  2 * time.Millisecond,
		}
		parsed, err := url.Parse(mediaURL)
		if err != nil {
			return safeclient.MediaProbe{}, err
		}
		return safeclient.MediaProbe{ContentType: "video/mp4", Duration: durations[parsed.Path]}, nil
	}

	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.bilibili.com/video/BV1ziEr6eErG/"})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	variants := content.Media[0].URLVariants
	got := []string{variants[0].URL, variants[1].URL, variants[2].URL, variants[3].URL}
	want := []string{
		"https://media.example.test/item-0-backup.mp4",
		"https://media.example.test/item-0-primary.mp4",
		"https://media.example.test/item-1-primary.mp4",
		"https://media.example.test/item-1-backup.mp4",
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("durl item order = %#v, want %#v", got, want)
	}
	if variants[0].DeliveryGroupID == "" || variants[0].DeliveryGroupID != variants[1].DeliveryGroupID {
		t.Fatalf("first durl group = %#v", variants[:2])
	}
	if variants[2].DeliveryGroupID == "" || variants[2].DeliveryGroupID != variants[3].DeliveryGroupID {
		t.Fatalf("second durl group = %#v", variants[2:])
	}
	if variants[0].DeliveryGroupID == variants[2].DeliveryGroupID {
		t.Fatalf("different durl items share delivery group %q", variants[0].DeliveryGroupID)
	}
}

func TestContentAdapterDoesNotGroupOrReorderBilibiliMIMEMismatch(t *testing.T) {
	client := mirrorContentClient(t, func(qn string) string {
		if qn != "80" {
			return `{"code": -404}`
		}
		return `{
			"code": 0,
			"data": {"durl": [{
				"url": "https://media.example.test/primary.mp4",
				"backup_url": ["https://media.example.test/backup.webm"]
			}]}
		}`
	})
	client.probeMedia = func(_ context.Context, mediaURL, _ string) (safeclient.MediaProbe, error) {
		if strings.HasSuffix(mediaURL, ".webm") {
			return safeclient.MediaProbe{ContentType: "video/webm", Duration: time.Millisecond}, nil
		}
		return safeclient.MediaProbe{ContentType: "video/mp4", RedirectCount: 1, Duration: 30 * time.Millisecond}, nil
	}

	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.bilibili.com/video/BV1ziEr6eErG/"})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	variants := content.Media[0].URLVariants
	if variants[0].URL != "https://media.example.test/primary.mp4" || variants[1].URL != "https://media.example.test/backup.webm" {
		t.Fatalf("MIME mismatch reordered variants: %#v", variants)
	}
	if variants[0].DeliveryGroupID == variants[1].DeliveryGroupID {
		t.Fatalf("MIME mismatch shares delivery group %q", variants[0].DeliveryGroupID)
	}
}

func TestContentAdapterDeduplicatesAndIsolatesUnsafeBilibiliMirrors(t *testing.T) {
	client := mirrorContentClient(t, func(qn string) string {
		if qn != "80" {
			return `{"code": -404}`
		}
		return `{
			"code": 0,
			"data": {"durl": [{
				"url": "https://media.example.test/primary.mp4",
				"backup_url": [
					" https://media.example.test/primary.mp4 ",
					"http://127.0.0.1/blocked.mp4",
					"https://media.example.test/probe-failed.mp4",
					"https://media.example.test/backup.mp4"
				],
				"size": 4096
			}]}
		}`
	})
	var probed []string
	client.probeMedia = func(_ context.Context, mediaURL, _ string) (safeclient.MediaProbe, error) {
		probed = append(probed, mediaURL)
		if strings.Contains(mediaURL, "probe-failed") {
			return safeclient.MediaProbe{}, errors.New("probe failed")
		}
		return safeclient.MediaProbe{FileSizeBytes: 4096, ContentType: "video/mp4"}, nil
	}

	content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.bilibili.com/video/BV1ziEr6eErG/"})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	variants := content.Media[0].URLVariants
	if len(variants) != 2 {
		t.Fatalf("URLVariants len = %d, want 2: %#v", len(variants), variants)
	}
	wantProbes := []string{
		"https://media.example.test/primary.mp4",
		"https://media.example.test/probe-failed.mp4",
		"https://media.example.test/backup.mp4",
	}
	if !reflect.DeepEqual(probed, wantProbes) {
		t.Fatalf("probe order = %#v, want %#v", probed, wantProbes)
	}
	if got, want := variants[1].VariantID, content.Media[0].MediaID+":qn:80:backup:3"; got != want {
		t.Fatalf("surviving backup VariantID = %q, want %q", got, want)
	}
}

func mirrorContentClient(t *testing.T, playResponse func(qn string) string) *Client {
	t.Helper()
	client := NewClient()
	client.httpClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		switch req.URL.Path {
		case "/x/web-interface/view":
			return jsonResponse(`{
				"code": 0,
				"data": {
					"bvid": "BV1ziEr6eErG",
					"title": "mirror test",
					"duration": 10,
					"pages": [{"cid": 111, "page": 1}]
				}
			}`)
		case "/x/player/playurl":
			return jsonResponse(playResponse(req.URL.Query().Get("qn")))
		default:
			t.Fatalf("unexpected path %s", req.URL.Path)
			return nil, nil
		}
	})}
	return client
}

func TestContentAdapterKeepsReadyWithMissingMetadataWarnings(t *testing.T) {
	client := NewClient()
	client.httpClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		switch req.URL.Path {
		case "/x/web-interface/view":
			return bilibiliJSONFixtureResponse(t, "view_partial_zero.json")
		case "/x/player/playurl":
			return jsonResponse(`{
				"code": 0,
				"data": {"durl": [{"url": "https://cdn.bilivideo.com/media/video.mp4"}]}
			}`)
		case "/media/video.mp4":
			return &http.Response{
				StatusCode: http.StatusPartialContent,
				Header: http.Header{
					"Content-Type":  {"video/mp4"},
					"Content-Range": {"bytes 0-0/1024"},
				},
				Body: io.NopCloser(strings.NewReader("x")),
			}, nil
		default:
			t.Fatalf("unexpected path %s", req.URL.Path)
			return nil, nil
		}
	})}

	got, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{
		URL: "https://www.bilibili.com/video/BV1ziEr6eErG/",
	})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	wantWarnings := []string{"missing_title", "missing_body", "missing_author", "missing_metrics"}
	if !reflect.DeepEqual(got.Warnings, wantWarnings) {
		t.Fatalf("Warnings = %#v, want %#v", got.Warnings, wantWarnings)
	}
	if got.ParseStatus != adapter.ParseStatusReady {
		t.Fatalf("ParseStatus = %d, want ready", got.ParseStatus)
	}
	if got.Metrics == nil || got.Metrics.LikeCount == nil || *got.Metrics.LikeCount != 0 || got.Metrics.ViewCount != nil || got.Metrics.CommentCount != nil || got.Metrics.ShareCount != nil || got.Metrics.CollectCount != nil || got.Metrics.PlatformMetrics != nil {
		t.Fatalf("partial fixture Metrics = %#v", got.Metrics)
	}
}

func TestContentAdapterRedactsProviderMessage(t *testing.T) {
	client := NewClient()
	client.httpClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if req.URL.Path != "/x/web-interface/view" {
			t.Fatalf("unexpected path %s", req.URL.Path)
		}
		return jsonResponse(`{
			"code": -404,
			"message": "https://evil.invalid/?token=provider-secret Cookie: cookie-secret Authorization: bearer-secret <html>private</html>"
		}`)
	})}

	_, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{
		Platform: adapter.PlatformBilibili,
		URL:      "https://www.bilibili.com/video/BV1ziEr6eErG/?token=input-secret",
	})
	if err == nil {
		t.Fatal("Resolve() succeeded, want provider rejection")
	}
	message := err.Error()
	for _, secret := range []string{"provider-secret", "cookie-secret", "bearer-secret", "input-secret", "<html>", "token="} {
		if strings.Contains(message, secret) {
			t.Fatalf("error leaked %q: %q", secret, message)
		}
	}
}

func value(input *int64) int64 {
	if input == nil {
		return -1
	}
	return *input
}

func bilibiliJSONFixtureResponse(t *testing.T, name string) (*http.Response, error) {
	t.Helper()
	payload, err := os.ReadFile(filepath.Join("testdata", name))
	if err != nil {
		t.Fatalf("read fixture %s: %v", name, err)
	}
	return jsonResponse(string(payload))
}
