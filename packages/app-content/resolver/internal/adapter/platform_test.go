package adapter

import (
	"context"
	"errors"
	"reflect"
	"testing"
)

func TestContentMetricsSnapshotShape(t *testing.T) {
	typ := reflect.TypeOf(ContentMetrics{})
	want := map[string]reflect.Type{
		"ViewCount":       reflect.TypeOf((*int64)(nil)),
		"LikeCount":       reflect.TypeOf((*int64)(nil)),
		"CommentCount":    reflect.TypeOf((*int64)(nil)),
		"ShareCount":      reflect.TypeOf((*int64)(nil)),
		"CollectCount":    reflect.TypeOf((*int64)(nil)),
		"PlatformMetrics": reflect.TypeOf(map[string]int64(nil)),
		"CapturedAt":      reflect.TypeOf((*int64)(nil)),
	}
	for name, wantType := range want {
		field, ok := typ.FieldByName(name)
		if !ok {
			t.Errorf("ContentMetrics.%s is missing", name)
			continue
		}
		if field.Type != wantType {
			t.Errorf("ContentMetrics.%s type = %v, want %v", name, field.Type, wantType)
		}
	}
}

func TestNormalizeContentMetricsPreservesExplicitZeroAndDefensivelyCopiesMap(t *testing.T) {
	zero := int64(0)
	metrics := &ContentMetrics{
		ViewCount: &zero,
		PlatformMetrics: map[string]int64{
			PlatformMetricCoinCount:    0,
			PlatformMetricDanmakuCount: 7,
		},
	}

	got, err := NormalizeContentMetrics(PlatformBilibili, metrics)
	if err != nil {
		t.Fatalf("NormalizeContentMetrics() error = %v", err)
	}
	if got == nil || got.ViewCount == nil || *got.ViewCount != 0 {
		t.Fatalf("explicit zero was lost: %#v", got)
	}
	if got.PlatformMetrics[PlatformMetricCoinCount] != 0 || got.PlatformMetrics[PlatformMetricDanmakuCount] != 7 {
		t.Fatalf("platform metrics = %#v", got.PlatformMetrics)
	}
	metrics.PlatformMetrics[PlatformMetricCoinCount] = 99
	if got.PlatformMetrics[PlatformMetricCoinCount] != 0 {
		t.Fatalf("normalized map aliases input: %#v", got.PlatformMetrics)
	}
}

func TestNormalizeContentMetricsTreatsCapturedAtAloneAsNoSnapshot(t *testing.T) {
	capturedAt := int64(1_900_000_000)
	got, err := NormalizeContentMetrics(PlatformDouyin, &ContentMetrics{CapturedAt: &capturedAt, PlatformMetrics: map[string]int64{}})
	if err != nil {
		t.Fatalf("NormalizeContentMetrics() error = %v", err)
	}
	if got != nil {
		t.Fatalf("captured_at-only snapshot = %#v, want nil", got)
	}
}

func TestNormalizeContentMetricsRejectsWholeInvalidSnapshot(t *testing.T) {
	negative := int64(-1)
	one := int64(1)
	tests := []struct {
		name     string
		platform Platform
		metrics  *ContentMetrics
	}{
		{name: "negative generic count", platform: PlatformDouyin, metrics: &ContentMetrics{LikeCount: &negative}},
		{name: "negative platform count", platform: PlatformBilibili, metrics: &ContentMetrics{LikeCount: &one, PlatformMetrics: map[string]int64{PlatformMetricCoinCount: -1}}},
		{name: "empty platform key", platform: PlatformBilibili, metrics: &ContentMetrics{PlatformMetrics: map[string]int64{"": 1}}},
		{name: "unknown platform key", platform: PlatformBilibili, metrics: &ContentMetrics{PlatformMetrics: map[string]int64{"triple_count": 1}}},
		{name: "generic semantic duplicated in platform map", platform: PlatformBilibili, metrics: &ContentMetrics{LikeCount: &one, PlatformMetrics: map[string]int64{"like_count": 1}}},
		{name: "douyin forbids platform key", platform: PlatformDouyin, metrics: &ContentMetrics{PlatformMetrics: map[string]int64{PlatformMetricCoinCount: 1}}},
		{name: "xiaohongshu forbids platform key", platform: PlatformXiaohongshu, metrics: &ContentMetrics{PlatformMetrics: map[string]int64{PlatformMetricDanmakuCount: 1}}},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := NormalizeContentMetrics(tc.platform, tc.metrics)
			if !errors.Is(err, ErrInvalidMetrics) {
				t.Fatalf("NormalizeContentMetrics() error = %v, want ErrInvalidMetrics", err)
			}
			if got != nil {
				t.Fatalf("invalid snapshot partially survived: %#v", got)
			}
		})
	}
}

func TestContentMetricsMissingExpectedUsesPlatformCapabilities(t *testing.T) {
	zero := int64(0)
	four := &ContentMetrics{LikeCount: &zero, CommentCount: &zero, ShareCount: &zero, CollectCount: &zero}
	if ContentMetricsMissingExpected(PlatformDouyin, four) || ContentMetricsMissingExpected(PlatformXiaohongshu, four) {
		t.Fatal("explicit zero in trusted four metrics was treated as missing")
	}
	if !ContentMetricsMissingExpected(PlatformBilibili, four) {
		t.Fatal("bilibili view/coin/danmaku absence was not detected")
	}
	bilibili := &ContentMetrics{
		ViewCount: &zero, LikeCount: &zero, CommentCount: &zero, ShareCount: &zero, CollectCount: &zero,
		PlatformMetrics: map[string]int64{PlatformMetricCoinCount: 0, PlatformMetricDanmakuCount: 0},
	}
	if ContentMetricsMissingExpected(PlatformBilibili, bilibili) {
		t.Fatal("complete bilibili explicit-zero metrics were treated as missing")
	}
}

func TestContentResolverReturnsCanonicalContentShape(t *testing.T) {
	var resolver ContentResolver = fakeContentResolver{}
	likeCount := int64(12)
	watermarked := false
	got, err := resolver.Resolve(context.Background(), Input{Platform: PlatformXiaohongshu})
	if err != nil {
		t.Fatalf("Resolve() error = %v", err)
	}
	if got.ContentKind != ContentKindImageNote || got.PrimaryMediaType != MediaTypeImage {
		t.Fatalf("content types = kind:%d primary:%d", got.ContentKind, got.PrimaryMediaType)
	}
	if got.Author == nil || got.Author.Nickname != "author" || got.Metrics == nil || got.Metrics.LikeCount == nil || *got.Metrics.LikeCount != likeCount {
		t.Fatalf("content snapshots = author:%#v metrics:%#v", got.Author, got.Metrics)
	}
	if len(got.Media) != 1 || got.Media[0].Role != MediaRoleVora || got.Media[0].URLVariants[0].Watermarked == nil || *got.Media[0].URLVariants[0].Watermarked != watermarked {
		t.Fatalf("content media = %#v", got.Media)
	}
}

type fakeContentResolver struct{}

func (fakeContentResolver) Resolve(context.Context, Input) (ResolvedContent, error) {
	likeCount := int64(12)
	watermarked := false
	return ResolvedContent{
		Platform:          PlatformXiaohongshu,
		PlatformContentID: "note-1",
		ContentKind:       ContentKindImageNote,
		PrimaryMediaType:  MediaTypeImage,
		Title:             "title",
		Body:              "body",
		Topics:            []string{"topic"},
		Author:            &ContentAuthor{Nickname: "author"},
		Metrics:           &ContentMetrics{LikeCount: &likeCount},
		Media: []ContentMedia{{
			MediaID:   "image-1",
			Position:  0,
			MediaType: MediaTypeImage,
			Role:      MediaRoleVora,
			URLVariants: []MediaURLVariant{{
				VariantID:   "image-1:origin",
				URL:         "https://cdn.example/image.jpg",
				Watermarked: &watermarked,
			}},
		}},
		Warnings: []string{"partial author"},
	}, nil
}
