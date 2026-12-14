package douyin

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	platformadapter "vora-agent/content-resolver/internal/adapter"
)

func TestResolveContentFromSanitizedFixtures(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name       string
		fixture    string
		contentID  string
		kind       platformadapter.ContentKind
		mediaCount int
		positions  []int32
		roles      []platformadapter.MediaRole
		partial    bool
		hasLive    bool
		warnings   []string
	}{
		{
			name: "video preserves safe mirrors", fixture: "video.html", contentID: "7000000000000000001",
			kind: platformadapter.ContentKindVideo, mediaCount: 2,
			positions: []int32{0, 0}, roles: []platformadapter.MediaRole{platformadapter.MediaRoleCover, platformadapter.MediaRolePrimary},
		},
		{
			name: "single image preserves complete metrics", fixture: "single_image.html", contentID: "7000000000000000002",
			kind: platformadapter.ContentKindImageNote, mediaCount: 1,
			positions: []int32{0}, roles: []platformadapter.MediaRole{platformadapter.MediaRolePrimary},
		},
		{
			name: "nine images retain platform order", fixture: "nine_images.html", contentID: "7000000000000000003",
			kind: platformadapter.ContentKindImageNote, mediaCount: 9,
			positions: []int32{0, 1, 2, 3, 4, 5, 6, 7, 8},
			roles: []platformadapter.MediaRole{
				platformadapter.MediaRolePrimary,
				platformadapter.MediaRoleVora, platformadapter.MediaRoleVora, platformadapter.MediaRoleVora,
				platformadapter.MediaRoleVora, platformadapter.MediaRoleVora, platformadapter.MediaRoleVora,
				platformadapter.MediaRoleVora, platformadapter.MediaRoleVora,
			}, warnings: []string{WarningMissingMetrics},
		},
		{
			name: "complete live retains still motion and derived preview", fixture: "live_complete.html", contentID: "7000000000000000004",
			kind: platformadapter.ContentKindImageNote, mediaCount: 3, hasLive: true,
			positions: []int32{0, 0, 0}, roles: []platformadapter.MediaRole{
				platformadapter.MediaRoleLiveStill, platformadapter.MediaRoleLiveMotion, platformadapter.MediaRoleDerivedPreview,
			}, warnings: []string{WarningMissingMetrics},
		},
		{
			name: "missing live motion keeps still as partial", fixture: "live_missing_motion.html", contentID: "7000000000000000005",
			kind: platformadapter.ContentKindImageNote, mediaCount: 1, partial: true, hasLive: false,
			positions: []int32{0}, roles: []platformadapter.MediaRole{platformadapter.MediaRoleLiveStill},
			warnings: []string{WarningPartialLivePair, WarningMissingMetrics},
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			item, err := ExtractItemForID(readFixture(t, tc.fixture), tc.contentID)
			if err != nil {
				t.Fatalf("extract fixture: %v", err)
			}
			client := fixtureClient(t)
			content, err := client.resolveContentFromItem(context.Background(), item, "https://www.douyin.com/note/"+tc.contentID)
			if err != nil {
				t.Fatalf("resolve content: %v", err)
			}
			if content.ContentKind != tc.kind || len(content.Media) != tc.mediaCount || content.HasLivePhoto != tc.hasLive {
				t.Fatalf("content kind/media/live = %v/%d/%v, want %v/%d/%v", content.ContentKind, len(content.Media), content.HasLivePhoto, tc.kind, tc.mediaCount, tc.hasLive)
			}
			if got := mediaPositions(content.Media); !reflect.DeepEqual(got, tc.positions) {
				t.Fatalf("positions = %#v, want %#v", got, tc.positions)
			}
			if got := mediaRoles(content.Media); !reflect.DeepEqual(got, tc.roles) {
				t.Fatalf("roles = %#v, want %#v", got, tc.roles)
			}
			if tc.partial != (content.ParseStatus == platformadapter.ParseStatusPartial) {
				t.Fatalf("parse status = %v, partial=%v", content.ParseStatus, tc.partial)
			}
			for _, warning := range tc.warnings {
				if !containsWarning(content.Warnings, warning) {
					t.Fatalf("warnings = %#v, want %q", content.Warnings, warning)
				}
			}
			assertStableMediaIdentity(t, content)
			if tc.fixture == "video.html" && len(content.Media[1].URLVariants) != 2 {
				t.Fatalf("video mirrors = %d, want 2", len(content.Media[1].URLVariants))
			}
			if tc.fixture == "video.html" {
				cover, primary := content.Media[0], content.Media[1]
				if cover.MediaType != platformadapter.MediaTypeImage || cover.Role != platformadapter.MediaRoleCover || cover.MediaID == primary.MediaID || !strings.HasPrefix(cover.MediaID, "douyin:media:generated:") {
					t.Fatalf("cover/primary identities = %#v / %#v", cover, primary)
				}
				if len(cover.URLVariants) != 1 || cover.URLVariants[0].FormatID != "video_cover" || cover.URLVariants[0].Source != "douyin_video_cover" {
					t.Fatalf("cover variants = %#v", cover.URLVariants)
				}
				if content.Metrics == nil || content.Metrics.LikeCount == nil || *content.Metrics.LikeCount != 0 || content.Metrics.CommentCount == nil || *content.Metrics.CommentCount != 0 || content.Metrics.ShareCount == nil || *content.Metrics.ShareCount != 0 || content.Metrics.CollectCount == nil || *content.Metrics.CollectCount != 0 || containsWarning(content.Warnings, WarningMissingMetrics) {
					t.Fatalf("explicit-zero fixture metrics = %#v warnings=%#v", content.Metrics, content.Warnings)
				}
			}
			if tc.fixture == "single_image.html" {
				if content.Metrics == nil || content.Metrics.LikeCount == nil || *content.Metrics.LikeCount != 0 || content.Metrics.CommentCount == nil || *content.Metrics.CommentCount != 2 || content.Metrics.ShareCount == nil || *content.Metrics.ShareCount != 3 || content.Metrics.CollectCount == nil || *content.Metrics.CollectCount != 4 || containsWarning(content.Warnings, WarningMissingMetrics) || content.ParseStatus != platformadapter.ParseStatusReady {
					t.Fatalf("complete image-note fixture metrics = %#v warnings=%#v status=%v", content.Metrics, content.Warnings, content.ParseStatus)
				}
			}
			if tc.fixture == "video.html" {
				for _, variant := range content.Media[1].URLVariants {
					if variant.Watermarked != nil {
						t.Fatalf("page mirror watermark = %v, want unknown", *variant.Watermarked)
					}
				}
			}
			if tc.fixture == "nine_images.html" && len(content.Media[0].URLVariants) != 2 {
				t.Fatalf("deduplicated first image mirrors = %d, want 2", len(content.Media[0].URLVariants))
			}
			if tc.fixture == "live_complete.html" && (content.Media[0].PairID == "" || content.Media[0].PairID != content.Media[1].PairID) {
				t.Fatalf("live pair ids = %q/%q", content.Media[0].PairID, content.Media[1].PairID)
			}
		})
	}
}

func TestResolveVideoDerivesWatermarkFreeCandidateAndDropsWatermarkedSource(t *testing.T) {
	t.Parallel()

	item := itemFromRaw(rawItem{
		ID: "7000000000000000101",
		Video: rawVideo{PlayAddr: rawPlayAddr{URLList: []string{
			"https://media.example.test/aweme/v1/playwm/?video_id=fixture",
		}}},
	}, nil)
	content, err := fixtureClient(t).resolveContentFromItem(context.Background(), item, CanonicalURL(item))
	if err != nil {
		t.Fatalf("resolve content: %v", err)
	}
	if len(content.Media) != 1 || len(content.Media[0].URLVariants) != 1 {
		t.Fatalf("media variants = %#v, want one watermark-free variant", content.Media)
	}
	variant := content.Media[0].URLVariants[0]
	if variant.URL != "https://media.example.test/aweme/v1/play/?video_id=fixture" {
		t.Fatalf("variant URL = %q, want derived watermark-free URL", variant.URL)
	}
	if variant.Watermarked == nil || *variant.Watermarked {
		t.Fatalf("variant watermark = %v, want false", variant.Watermarked)
	}
}

func TestContentMetadataMetricsPolicy(t *testing.T) {
	zero := int64(0)
	complete := contentMetadata(Item{Metrics: &ItemMetrics{
		LikeCount: &zero, CommentCount: &zero, ShareCount: &zero, CollectCount: &zero,
	}})
	if complete.Metrics == nil || platformadapter.ContentMetricsMissingExpected(platformadapter.PlatformDouyin, complete.Metrics) || containsWarning(complete.Warnings, WarningMissingMetrics) {
		t.Fatalf("explicit zero metrics policy = %#v", complete)
	}

	partial := contentMetadata(Item{Metrics: &ItemMetrics{LikeCount: &zero}})
	if !containsWarning(partial.Warnings, WarningMissingMetrics) {
		t.Fatalf("partial metrics warnings = %#v", partial.Warnings)
	}

	negative := int64(-1)
	invalid := contentMetadata(Item{Metrics: &ItemMetrics{LikeCount: &negative}})
	if invalid.Metrics != nil || !containsWarning(invalid.Warnings, platformadapter.WarningInvalidMetrics) {
		t.Fatalf("invalid metrics policy = %#v", invalid)
	}
}

func TestStableIdentitiesSurviveMediaAndMirrorReordering(t *testing.T) {
	t.Parallel()

	vora, err := ExtractItemForID(readFixture(t, "nine_images.html"), "7000000000000000003")
	if err != nil {
		t.Fatalf("extract vora: %v", err)
	}
	vora.Images[0].ID = "tos/image/one"
	vora.Images[1].ID = "tos/image/two"
	firstVora, err := fixtureClient(t).resolveContentFromItem(context.Background(), vora, CanonicalURL(vora))
	if err != nil {
		t.Fatalf("resolve vora: %v", err)
	}
	vora.Images[0], vora.Images[1] = vora.Images[1], vora.Images[0]
	secondVora, err := fixtureClient(t).resolveContentFromItem(context.Background(), vora, CanonicalURL(vora))
	if err != nil {
		t.Fatalf("resolve reordered vora: %v", err)
	}
	assertURLIdentityMapEqual(t, mediaIDsByURL(firstVora), mediaIDsByURL(secondVora))

	video, err := ExtractItemForID(readFixture(t, "video.html"), "7000000000000000001")
	if err != nil {
		t.Fatalf("extract video: %v", err)
	}
	firstVideo, err := fixtureClient(t).resolveContentFromItem(context.Background(), video, CanonicalURL(video))
	if err != nil {
		t.Fatalf("resolve video: %v", err)
	}
	video.VideoURLVariants[0], video.VideoURLVariants[1] = video.VideoURLVariants[1], video.VideoURLVariants[0]
	secondVideo, err := fixtureClient(t).resolveContentFromItem(context.Background(), video, CanonicalURL(video))
	if err != nil {
		t.Fatalf("resolve reordered video: %v", err)
	}
	assertURLIdentityMapEqual(t, variantIDsByURL(firstVideo), variantIDsByURL(secondVideo))
	assertUniqueVariantIDs(t, firstVideo.Media[0].URLVariants)
}

func TestVariantIdentityIgnoresRotatingMediaURL(t *testing.T) {
	t.Parallel()

	item := Item{
		ID:    "7000000000000000080",
		Title: "rotating URL",
		Body:  "stable platform format",
		VideoURLVariants: []PlayURL{{
			FormatID: "platform_play_slot_0",
			URL:      "https://media.example.test/old-path.mp4?signature=old",
		}},
	}
	first, err := fixtureClient(t).resolveContentFromItem(context.Background(), item, CanonicalURL(item))
	if err != nil {
		t.Fatalf("resolve first URL: %v", err)
	}
	item.VideoURLVariants[0].URL = "https://media.example.test/completely-new-path.mp4?signature=new"
	second, err := fixtureClient(t).resolveContentFromItem(context.Background(), item, CanonicalURL(item))
	if err != nil {
		t.Fatalf("resolve rotated URL: %v", err)
	}
	firstID := first.Media[0].URLVariants[0].VariantID
	secondID := second.Media[0].URLVariants[0].VariantID
	if firstID != secondID {
		t.Fatalf("variant id changed with URL rotation: first=%q second=%q", firstID, secondID)
	}
}

func TestVariantIdentitySurvivesFreshMirrorListReordering(t *testing.T) {
	t.Parallel()

	urls := []string{
		"https://media.example.test/mirror-b.mp4?signature=b",
		"https://media.example.test/mirror-a.mp4?signature=a",
	}
	makeItem := func(values []string) Item {
		return itemFromRaw(rawItem{
			ID:          "7000000000000000076",
			ItemTitle:   "mirror order",
			Description: "fresh parse",
			Video:       rawVideo{PlayAddr: rawPlayAddr{URLList: values}},
		}, nil)
	}
	first, err := fixtureClient(t).resolveContentFromItem(context.Background(), makeItem(urls), "")
	if err != nil {
		t.Fatalf("resolve first order: %v", err)
	}
	second, err := fixtureClient(t).resolveContentFromItem(context.Background(), makeItem([]string{urls[1], urls[0]}), "")
	if err != nil {
		t.Fatalf("resolve reversed order: %v", err)
	}
	assertURLIdentityMapEqual(t, variantIDsByURL(first), variantIDsByURL(second))
}

func TestDeliveryGroupsOnlyJoinMirrorsOfSameRendition(t *testing.T) {
	t.Parallel()

	knownFalse := false
	item := Item{
		ID: "7000000000000000085",
		VideoURLVariants: []PlayURL{
			{FormatID: "play_a", BaseFormatID: "play_h264", Source: "douyin_play_a", Quality: "HD", URL: "https://media.example.test/play-a.mp4?token=private-a", Watermarked: &knownFalse, Lossy: &knownFalse},
			{FormatID: "play_b", BaseFormatID: "play_h264", Source: "douyin_play_b", Quality: "HD", URL: "https://media.example.test/play-b.mp4?token=private-b", Watermarked: &knownFalse, Lossy: &knownFalse},
			{FormatID: "play_h265", BaseFormatID: "play_h265", Source: "douyin_play_h265", Quality: "HD", URL: "https://media.example.test/h265.mp4?token=private-c", Watermarked: &knownFalse, Lossy: &knownFalse},
		},
	}
	content, err := fixtureClient(t).resolveContentFromItem(context.Background(), item, CanonicalURL(item))
	if err != nil {
		t.Fatalf("resolve content: %v", err)
	}
	if len(content.Media) != 1 || len(content.Media[0].URLVariants) != 3 {
		t.Fatalf("media variants = %#v, want three endpoints", content.Media)
	}
	groups := make(map[string]string)
	for _, variant := range content.Media[0].URLVariants {
		if variant.DeliveryGroupID == "" || strings.Contains(variant.DeliveryGroupID, "example.test") || strings.Contains(variant.DeliveryGroupID, "?") {
			t.Fatalf("unsafe delivery group id: %q", variant.DeliveryGroupID)
		}
		groups[variant.URL] = variant.DeliveryGroupID
	}
	if groups["https://media.example.test/play-a.mp4?token=private-a"] != groups["https://media.example.test/play-b.mp4?token=private-b"] {
		t.Fatalf("same-rendition mirrors have different groups: %#v", groups)
	}
	if groups["https://media.example.test/play-a.mp4?token=private-a"] == groups["https://media.example.test/h265.mp4?token=private-c"] {
		t.Fatalf("different renditions share a group: %#v", groups)
	}
}

func TestExtractedBitRateMirrorsReceiveConservativeDeliveryGroups(t *testing.T) {
	t.Parallel()

	item, err := ExtractAppDetailItem(`{
		"status_code": 0,
		"aweme_detail": {
			"aweme_id": "7000000000000000100",
			"desc": "real extractor delivery groups",
			"video": {
				"duration": 1234,
				"width": 1920,
				"height": 1080,
				"play_addr_h264": {"url_list": [
					"https://media.example.test/h264-unknown-quality-a.mp4?watermark=0",
					"https://media.example.test/h264-unknown-quality-b.mp4?watermark=0"
				]},
				"bit_rate": [
					{
						"bit_rate": 3000000,
						"gear_name": "normal_1080_0",
						"is_h265": 1,
						"play_addr": {"width": 1920, "height": 1080, "data_size": 25100000, "url_list": [
							"https://media.example.test/h265-1080-a.mp4?watermark=0",
							"https://media.example.test/h265-1080-b.mp4?watermark=0",
							"https://media.example.test/h265-1080-watermarked.mp4?watermark=1"
						]},
						"fps": 30
					},
					{
						"bit_rate": 1500000,
						"gear_name": "normal_720_0",
						"is_h265": 1,
						"play_addr": {"width": 1280, "height": 720, "data_size": 9500000, "url_list": [
							"https://media.example.test/h265-720.mp4?watermark=0"
						]},
						"fps": 30
					}
				]
			}
		}
	}`)
	if err != nil {
		t.Fatalf("extract app detail: %v", err)
	}
	content, err := fixtureClient(t).resolveContentFromItem(context.Background(), item, CanonicalURL(item))
	if err != nil {
		t.Fatalf("resolve extracted content: %v", err)
	}
	if len(content.Media) != 1 || len(content.Media[0].URLVariants) != 5 {
		t.Fatalf("media variants = %#v, want five watermark-free endpoints", content.Media)
	}

	groups := make(map[string]string, len(content.Media[0].URLVariants))
	renditions := make(map[string]string, len(content.Media[0].URLVariants))
	for _, variant := range content.Media[0].URLVariants {
		groups[variant.URL] = variant.DeliveryGroupID
		renditions[variant.URL] = variant.RenditionID
	}
	primaryGroup := groups["https://media.example.test/h265-1080-a.mp4?watermark=0"]
	if primaryGroup == "" || primaryGroup != groups["https://media.example.test/h265-1080-b.mp4?watermark=0"] {
		t.Fatalf("same extracted rendition mirrors did not share a group: %#v", groups)
	}
	if renditions["https://media.example.test/h265-1080-a.mp4?watermark=0"] == "" || renditions["https://media.example.test/h265-1080-a.mp4?watermark=0"] != renditions["https://media.example.test/h265-1080-b.mp4?watermark=0"] {
		t.Fatalf("same extracted rendition mirrors did not share rendition id: %#v", renditions)
	}
	qualityMismatchGroup := groups["https://media.example.test/h265-720.mp4?watermark=0"]
	if qualityMismatchGroup == "" || primaryGroup == qualityMismatchGroup {
		t.Fatalf("different extracted quality shared a group: %#v", groups)
	}
	for _, variant := range content.Media[0].URLVariants {
		if variant.Quality == "normal_1080_0" && (variant.Width != 1920 || variant.Height != 1080 || variant.Codec != "h265" || variant.BitrateBPS != 3_000_000 || variant.FileSizeBytes != 25_100_000) {
			t.Fatalf("1080p rendition metadata = %#v", variant)
		}
	}
	if _, ok := groups["https://media.example.test/h265-1080-watermarked.mp4?watermark=1"]; ok {
		t.Fatalf("watermarked endpoint was retained: %#v", groups)
	}
	for _, rawURL := range []string{
		"https://media.example.test/h264-unknown-quality-a.mp4?watermark=0",
		"https://media.example.test/h264-unknown-quality-b.mp4?watermark=0",
	} {
		if groups[rawURL] != "" {
			t.Fatalf("candidate without explicit quality received a group: %#v", groups)
		}
	}
}

func TestProbeOrderingStaysWithinDouyinDeliveryGroup(t *testing.T) {
	t.Parallel()

	knownFalse := false
	item := Item{
		ID: "7000000000000000086",
		VideoURLVariants: []PlayURL{
			{FormatID: "play_entry", BaseFormatID: "play_h264", Source: "douyin_play_entry", Quality: "HD", URL: "https://media.example.test/a-redirect.mp4", Watermarked: &knownFalse, Lossy: &knownFalse},
			{FormatID: "play_direct", BaseFormatID: "play_h264", Source: "douyin_play_direct", Quality: "HD", URL: "https://media.example.test/b-direct.mp4", Watermarked: &knownFalse, Lossy: &knownFalse},
			{FormatID: "h265_direct", BaseFormatID: "play_h265", Source: "douyin_h265_direct", Quality: "HD", URL: "https://media.example.test/c-other-rendition.mp4", Watermarked: &knownFalse, Lossy: &knownFalse},
		},
	}
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if req.URL.Path == "/a-redirect.mp4" {
			return &http.Response{
				StatusCode: http.StatusFound,
				Header:     http.Header{"Location": {"https://media.example.test/a-final.mp4"}},
				Body:       io.NopCloser(strings.NewReader("")),
				Request:    req,
			}, nil
		}
		return &http.Response{
			StatusCode: http.StatusPartialContent,
			Header: http.Header{
				"Content-Type":  {"video/mp4"},
				"Content-Range": {"bytes 0-0/4096"},
			},
			Body: io.NopCloser(strings.NewReader("x")),
		}, nil
	})}

	content, err := client.resolveContentFromItem(context.Background(), item, CanonicalURL(item))
	if err != nil {
		t.Fatalf("resolve content: %v", err)
	}
	variants := content.Media[0].URLVariants
	got := []string{variants[0].URL, variants[1].URL, variants[2].URL}
	want := []string{
		"https://media.example.test/b-direct.mp4",
		"https://media.example.test/a-redirect.mp4",
		"https://media.example.test/c-other-rendition.mp4",
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("sorted URLs = %#v, want %#v", got, want)
	}
	if !variants[0].IsPrimary || variants[1].IsPrimary || variants[2].IsPrimary {
		t.Fatalf("primary flags = %#v", variants)
	}
	if variants[0].DeliveryGroupID == "" || variants[0].DeliveryGroupID != variants[1].DeliveryGroupID || variants[0].DeliveryGroupID == variants[2].DeliveryGroupID {
		t.Fatalf("delivery groups = %#v", variants)
	}
}

func TestDouyinDeliveryGroupRequiresExplicitEquivalentSemantics(t *testing.T) {
	t.Parallel()

	knownFalse := false
	knownTrue := true
	tests := []struct {
		name       string
		firstMIME  string
		secondMIME string
		configure  func(*canonicalCandidate, *canonicalCandidate)
		wantEmpty  bool
	}{
		{name: "unknown quality", wantEmpty: true, configure: func(first, second *canonicalCandidate) { first.Quality, second.Quality = "", "" }},
		{name: "unknown MIME", firstMIME: "application/octet-stream", secondMIME: "application/octet-stream", wantEmpty: true},
		{name: "unknown codec", wantEmpty: true, configure: func(first, second *canonicalCandidate) { first.BaseFormatID, second.BaseFormatID = "play", "play" }},
		{name: "unknown watermark", wantEmpty: true, configure: func(first, second *canonicalCandidate) { first.Watermarked, second.Watermarked = nil, nil }},
		{name: "unknown lossy", wantEmpty: true, configure: func(first, second *canonicalCandidate) { first.Lossy, second.Lossy = nil, nil }},
		{name: "quality mismatch", configure: func(_, second *canonicalCandidate) { second.Quality = "SD" }},
		{name: "MIME mismatch", firstMIME: "video/mp4", secondMIME: "video/webm"},
		{name: "watermark mismatch", configure: func(_, second *canonicalCandidate) { second.Watermarked = &knownTrue }},
		{name: "lossy mismatch", configure: func(_, second *canonicalCandidate) { second.Lossy = &knownTrue }},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			firstMIME := tc.firstMIME
			if firstMIME == "" {
				firstMIME = "video/mp4"
			}
			secondMIME := tc.secondMIME
			if secondMIME == "" {
				secondMIME = "video/mp4"
			}
			first := canonicalCandidate{FormatID: "first", BaseFormatID: "play_h264", Source: "douyin_first", Quality: "HD", URL: "https://media.example.test/a-entry.mp4", Watermarked: &knownFalse, Lossy: &knownFalse}
			second := canonicalCandidate{FormatID: "second", BaseFormatID: "play_h264", Source: "douyin_second", Quality: "HD", URL: "https://media.example.test/b-direct.mp4", Watermarked: &knownFalse, Lossy: &knownFalse}
			if tc.configure != nil {
				tc.configure(&first, &second)
			}
			client := NewClient()
			client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
				if req.URL.Path == "/a-entry.mp4" {
					return &http.Response{
						StatusCode: http.StatusFound,
						Header:     http.Header{"Location": {"https://media.example.test/a-final.mp4"}},
						Body:       io.NopCloser(strings.NewReader("")),
						Request:    req,
					}, nil
				}
				contentType := secondMIME
				if req.URL.Path == "/a-final.mp4" {
					contentType = firstMIME
				}
				return &http.Response{
					StatusCode: http.StatusPartialContent,
					Header: http.Header{
						"Content-Type":  {contentType},
						"Content-Range": {"bytes 0-0/4096"},
					},
					Body: io.NopCloser(strings.NewReader("x")),
				}, nil
			})}

			variants, dropped := client.probeCanonicalCandidates(context.Background(), []canonicalCandidate{first, second}, "https://www.douyin.com/video/7000000000000000087", "douyin:media:7000000000000000087", platformadapter.MediaTypeVideo, 1280, 720, 1000, 30, "video.mp4")
			if dropped != 0 || len(variants) != 2 {
				t.Fatalf("variants/dropped = %#v/%d", variants, dropped)
			}
			if variants[0].URL != first.URL || variants[1].URL != second.URL {
				t.Fatalf("non-equivalent candidates reordered: %#v", variants)
			}
			if tc.wantEmpty {
				if variants[0].DeliveryGroupID != "" || variants[1].DeliveryGroupID != "" {
					t.Fatalf("unknown semantics authorized groups: %#v", variants)
				}
				return
			}
			if variants[0].DeliveryGroupID == "" || variants[1].DeliveryGroupID == "" || variants[0].DeliveryGroupID == variants[1].DeliveryGroupID {
				t.Fatalf("mismatched semantics groups = %#v", variants)
			}
		})
	}
}

func TestSyntheticImageIdentityIsScopedToContent(t *testing.T) {
	t.Parallel()

	makeItem := func(contentID, mediaURL string) Item {
		return itemFromRaw(rawItem{
			ID:          contentID,
			ItemTitle:   "missing image URI",
			Description: "fallback identity",
			Images: []rawImage{{
				DisplayImage: rawPlayAddr{URLList: []string{mediaURL}},
			}},
		}, nil)
	}
	first, err := fixtureClient(t).resolveContentFromItem(context.Background(), makeItem("7000000000000000078", "https://media.example.test/image-a.jpg"), "")
	if err != nil {
		t.Fatalf("resolve first content: %v", err)
	}
	second, err := fixtureClient(t).resolveContentFromItem(context.Background(), makeItem("7000000000000000079", "https://media.example.test/image-b.jpg"), "")
	if err != nil {
		t.Fatalf("resolve second content: %v", err)
	}
	if first.Media[0].MediaID == second.Media[0].MediaID {
		t.Fatalf("synthetic image IDs collided across contents: %q", first.Media[0].MediaID)
	}
}

func TestResolvedMediaUsesProbedContentType(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name        string
		item        Item
		contentType string
		mimeType    string
		format      string
		extension   string
	}{
		{
			name: "webp image",
			item: Item{ID: "7000000000000000081", Title: "webp", Body: "image", Images: []Image{{
				ID: "webp-1", URLVariants: []ImageURLVariant{{FormatID: "origin", URL: "https://media.example.test/original.webp"}},
			}}},
			contentType: "image/webp", mimeType: "image/webp", format: "webp", extension: ".webp",
		},
		{
			name: "quicktime motion",
			item: Item{ID: "7000000000000000082", Title: "mov", Body: "video", VideoURLVariants: []PlayURL{{
				FormatID: "quicktime", URL: "https://media.example.test/original.mov",
			}}},
			contentType: "video/quicktime", mimeType: "video/quicktime", format: "mov", extension: ".mov",
		},
		{
			name: "opaque image preserves supplied extension",
			item: Item{ID: "7000000000000000084", Title: "opaque", Body: "image", Images: []Image{{
				ID: "opaque-1", URLVariants: []ImageURLVariant{{FormatID: "origin", URL: "https://media.example.test/original.jpg"}},
			}}},
			contentType: "application/octet-stream", mimeType: "application/octet-stream", format: "", extension: ".jpg",
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			client := clientReturningContentType(t, tc.contentType)
			content, err := client.resolveContentFromItem(context.Background(), tc.item, CanonicalURL(tc.item))
			if err != nil {
				t.Fatalf("resolve content: %v", err)
			}
			media := content.Media[0]
			variant := media.URLVariants[0]
			if media.MimeType != tc.mimeType || variant.MimeType != tc.mimeType || media.Format != tc.format {
				t.Fatalf("media mime/format = %q/%q/%q, want %q/%q/%q", media.MimeType, variant.MimeType, media.Format, tc.mimeType, tc.mimeType, tc.format)
			}
			if !strings.HasSuffix(variant.Filename, tc.extension) {
				t.Fatalf("filename = %q, want extension %q", variant.Filename, tc.extension)
			}
		})
	}
}

func TestResolveVideoKeepsReadyWhenOnlyBackupCandidateIsUnavailable(t *testing.T) {
	t.Parallel()

	zero := int64(0)
	item := Item{
		ID:       "7000000000000000084",
		Title:    "usable primary video",
		Body:     "one unavailable backup must not downgrade the content",
		AuthorID: "author-1",
		Author:   "author",
		Metrics: &ItemMetrics{
			LikeCount: &zero, CommentCount: &zero, ShareCount: &zero, CollectCount: &zero,
		},
		VideoURLVariants: []PlayURL{
			{FormatID: "primary", URL: "https://media.example.test/primary.mp4"},
			{FormatID: "backup", URL: "https://media.example.test/unavailable.mp4"},
		},
	}
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if strings.Contains(req.URL.Path, "unavailable") {
			return &http.Response{
				StatusCode: http.StatusNotFound,
				Body:       io.NopCloser(strings.NewReader("")),
			}, nil
		}
		return &http.Response{
			StatusCode: http.StatusPartialContent,
			Header: http.Header{
				"Content-Type":  {"video/mp4"},
				"Content-Range": {"bytes 0-0/4096"},
			},
			Body: io.NopCloser(strings.NewReader("x")),
		}, nil
	})}

	content, err := client.resolveContentFromItem(context.Background(), item, CanonicalURL(item))
	if err != nil {
		t.Fatalf("resolve content: %v", err)
	}
	if len(content.Media) != 1 || len(content.Media[0].URLVariants) != 1 {
		t.Fatalf("media variants = %#v, want one usable primary variant", content.Media)
	}
	if !containsWarning(content.Warnings, WarningPartialMedia) {
		t.Fatalf("warnings = %#v, want %q", content.Warnings, WarningPartialMedia)
	}
	if content.ParseStatus != platformadapter.ParseStatusReady {
		t.Fatalf("parse status = %v, want ready", content.ParseStatus)
	}
}

func TestResolveContentRejectsMoreThanFiftyLogicalMediaBeforeProbe(t *testing.T) {
	t.Parallel()

	item := Item{ID: "7000000000000000083", Title: "too many", Body: "live vora"}
	for index := 0; index < 25; index++ {
		item.Images = append(item.Images, Image{
			ID:               fmt.Sprintf("live-%d", index),
			IsLivePhoto:      true,
			URLVariants:      []ImageURLVariant{{URL: fmt.Sprintf("https://media.example.test/image-%d.jpg", index)}},
			MotionCandidates: []PlayURL{{URL: fmt.Sprintf("https://media.example.test/motion-%d.mp4", index)}},
		})
	}
	item.VideoURLVariants = []PlayURL{{URL: "https://media.example.test/derived-preview.mp4"}}
	requests := 0
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(*http.Request) (*http.Response, error) {
		requests++
		return &http.Response{StatusCode: http.StatusPartialContent, Header: http.Header{"Content-Type": {"video/mp4"}}, Body: io.NopCloser(strings.NewReader("x"))}, nil
	})}
	_, err := client.resolveContentFromItem(context.Background(), item, CanonicalURL(item))
	if err == nil || !strings.Contains(err.Error(), "too many media") {
		t.Fatalf("resolve error = %v, want explicit media limit error", err)
	}
	if requests != 0 {
		t.Fatalf("media probes = %d, want 0 before limit rejection", requests)
	}
}

func TestDerivedPreviewNeverSubstitutesUnsafeOriginalImage(t *testing.T) {
	t.Parallel()

	item := Item{
		ID:    "7000000000000000098",
		Title: "unsafe original",
		Body:  "derived preview must not replace it",
		Images: []Image{{
			ID: "unsafe-image",
			URLVariants: []ImageURLVariant{{
				URL: "http://127.0.0.1/private.jpg",
			}},
		}},
		VideoURLVariants: []PlayURL{{FormatID: "preview", URL: "https://media.example.test/derived-preview.mp4"}},
	}
	content, err := fixtureClient(t).resolveContentFromItem(context.Background(), item, "https://www.douyin.com/note/7000000000000000098")
	if err == nil {
		t.Fatal("derived preview unexpectedly replaced the original image")
	}
	if len(content.Media) != 0 {
		t.Fatalf("media = %#v, want no derived-only content", content.Media)
	}
}

func TestMediaRedirectCannotReachPrivateNetwork(t *testing.T) {
	t.Parallel()

	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		return &http.Response{
			StatusCode: http.StatusFound,
			Header:     http.Header{"Location": {"http://127.0.0.1/private.mp4"}},
			Body:       io.NopCloser(strings.NewReader("")),
		}, nil
	})}
	if _, err := client.probeMedia(context.Background(), "https://media.example.test/video.mp4", "https://www.douyin.com/video/7000000000000000001"); err == nil {
		t.Fatal("private-network media redirect unexpectedly allowed")
	}
}

func TestResolveContentRejectsUnsafeMediaWithoutLeakingSecrets(t *testing.T) {
	t.Parallel()

	const sentinel = "signed-query-secret"
	item := Item{
		ID:    "7000000000000000099",
		Title: "unsafe",
		Images: []Image{{
			ID: "unsafe-image",
			URLVariants: []ImageURLVariant{{
				URL: "http://127.0.0.1/private.jpg?signature=" + sentinel,
			}},
		}},
	}
	content, err := fixtureClient(t).resolveContentFromItem(context.Background(), item, "https://www.douyin.com/note/7000000000000000099")
	if err == nil {
		t.Fatal("unsafe-only media unexpectedly resolved")
	}
	serialized := err.Error() + strings.Join(content.Warnings, " ") + content.CanonicalURL
	if strings.Contains(serialized, sentinel) || strings.Contains(serialized, "127.0.0.1") || strings.Contains(serialized, "Authorization") || strings.Contains(serialized, "Cookie") {
		t.Fatalf("sensitive media evidence leaked: %q", serialized)
	}
}

func TestExtractItemForIDDoesNotDependOnLoaderMapOrder(t *testing.T) {
	t.Parallel()

	item, err := ExtractItemForID(readFixture(t, "video.html"), "7000000000000000001")
	if err != nil {
		t.Fatalf("extract requested item: %v", err)
	}
	if item.ID != "7000000000000000001" {
		t.Fatalf("item id = %q", item.ID)
	}
}

func TestCanonicalURLUsesResolvedContentKindAndDropsQuery(t *testing.T) {
	t.Parallel()

	if got := CanonicalURL(Item{ID: "7000000000000000001"}); got != "https://www.douyin.com/video/7000000000000000001" {
		t.Fatalf("video canonical = %q", got)
	}
	if got := CanonicalURL(Item{ID: "7000000000000000002", Images: []Image{{ID: "image-1"}}}); got != "https://www.douyin.com/note/7000000000000000002" {
		t.Fatalf("note canonical = %q", got)
	}
	if got := NormalizeInput("https://www.douyin.com/note/7000000000000000002?x-bogus=secret"); got != "https://www.douyin.com/note/7000000000000000002" {
		t.Fatalf("normalized note = %q", got)
	}
}

func fixtureClient(t *testing.T) *Client {
	t.Helper()
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if req.URL.Hostname() != "media.example.test" {
			t.Fatalf("unexpected media host %q", req.URL.Hostname())
		}
		contentType := "video/mp4"
		if strings.Contains(req.URL.Path, "image") || strings.HasSuffix(req.URL.Path, ".jpg") {
			contentType = "image/jpeg"
		}
		return &http.Response{
			StatusCode: http.StatusPartialContent,
			Header: http.Header{
				"Content-Type":  {contentType},
				"Content-Range": {"bytes 0-0/4096"},
			},
			Body: io.NopCloser(strings.NewReader("x")),
		}, nil
	})}
	return client
}

func clientReturningContentType(t *testing.T, contentType string) *Client {
	t.Helper()
	client := NewClient()
	client.HTTPClient = &http.Client{Transport: roundTripFunc(func(req *http.Request) (*http.Response, error) {
		if req.URL.Hostname() != "media.example.test" {
			t.Fatalf("unexpected media host %q", req.URL.Hostname())
		}
		return &http.Response{
			StatusCode: http.StatusPartialContent,
			Header: http.Header{
				"Content-Type":  {contentType},
				"Content-Range": {"bytes 0-0/4096"},
			},
			Body: io.NopCloser(strings.NewReader("x")),
		}, nil
	})}
	return client
}

func readFixture(t *testing.T, name string) string {
	t.Helper()
	payload, err := os.ReadFile(filepath.Join("testdata", name))
	if err != nil {
		t.Fatalf("read fixture %s: %v", name, err)
	}
	return string(payload)
}

func mediaPositions(media []platformadapter.ContentMedia) []int32 {
	out := make([]int32, 0, len(media))
	for _, item := range media {
		out = append(out, item.Position)
	}
	return out
}

func mediaRoles(media []platformadapter.ContentMedia) []platformadapter.MediaRole {
	out := make([]platformadapter.MediaRole, 0, len(media))
	for _, item := range media {
		out = append(out, item.Role)
	}
	return out
}

func assertStableMediaIdentity(t *testing.T, content platformadapter.ResolvedContent) {
	t.Helper()
	for _, media := range content.Media {
		if media.MediaID == "" || strings.Contains(media.MediaID, "http") || strings.Contains(media.MediaID, "?") {
			t.Fatalf("unstable media id %q", media.MediaID)
		}
		for _, variant := range media.URLVariants {
			if variant.VariantID == "" || strings.Contains(variant.VariantID, "http") || strings.Contains(variant.VariantID, "?") {
				t.Fatalf("unstable variant id %q", variant.VariantID)
			}
		}
	}
}

func containsWarning(warnings []string, target string) bool {
	for _, warning := range warnings {
		if warning == target {
			return true
		}
	}
	return false
}

func mediaIDsByURL(content platformadapter.ResolvedContent) map[string]string {
	out := make(map[string]string)
	for _, media := range content.Media {
		for _, variant := range media.URLVariants {
			out[variant.URL] = media.MediaID
		}
	}
	return out
}

func variantIDsByURL(content platformadapter.ResolvedContent) map[string]string {
	out := make(map[string]string)
	for _, media := range content.Media {
		for _, variant := range media.URLVariants {
			out[variant.URL] = variant.VariantID
		}
	}
	return out
}

func assertURLIdentityMapEqual(t *testing.T, first, second map[string]string) {
	t.Helper()
	if !reflect.DeepEqual(first, second) {
		t.Fatalf("URL identities changed across reordering: first=%#v second=%#v", first, second)
	}
}

func assertUniqueVariantIDs(t *testing.T, variants []platformadapter.MediaURLVariant) {
	t.Helper()
	seen := make(map[string]struct{}, len(variants))
	for _, variant := range variants {
		if _, ok := seen[variant.VariantID]; ok {
			t.Fatalf("duplicate variant id %q", variant.VariantID)
		}
		seen[variant.VariantID] = struct{}{}
	}
}
