package adapter

import (
	"context"
	"errors"
)

// Platform 是 content-resolver 内部统一的平台标识。
type Platform string

const (
	PlatformDouyin       Platform = "douyin"
	PlatformXiaohongshu  Platform = "xiaohongshu"
	PlatformBilibili     Platform = "bilibili"
	PlatformKuaishouTODO Platform = "kuaishou"
)

const (
	PlatformMetricCoinCount    = "coin_count"
	PlatformMetricDanmakuCount = "danmaku_count"
	WarningInvalidMetrics      = "invalid_metrics"
)

var ErrInvalidMetrics = errors.New("invalid content metrics")

// Input 是 detector 交给平台 adapter 的规范化输入。
type Input struct {
	RawInput     string
	Platform     Platform
	URL          string
	CanonicalURL string
}

type ContentKind int32

const (
	ContentKindUnknown ContentKind = iota
	ContentKindVideo
	ContentKindImageNote
)

type MediaType int32

const (
	MediaTypeUnknown MediaType = iota
	MediaTypeImage
	MediaTypeVideo
)

type MediaRole int32

const (
	MediaRoleUnknown MediaRole = iota
	MediaRolePrimary
	MediaRoleCover
	MediaRoleVora
	MediaRoleLiveStill
	MediaRoleLiveMotion
	MediaRoleDerivedPreview
)

type ParseStatus int32

const (
	ParseStatusUnknown ParseStatus = iota
	ParseStatusReady
	ParseStatusPartial
)

type ContentAuthor struct {
	PlatformAuthorID string
	Nickname         string
	AvatarURL        string
	ProfileURL       string
}

type ContentMetrics struct {
	ViewCount       *int64
	LikeCount       *int64
	CommentCount    *int64
	ShareCount      *int64
	CollectCount    *int64
	PlatformMetrics map[string]int64
	CapturedAt      *int64
}

// NormalizeContentMetrics validates one platform snapshot and returns an
// ownership-safe copy. CapturedAt alone is not an observed snapshot.
func NormalizeContentMetrics(platform Platform, metrics *ContentMetrics) (*ContentMetrics, error) {
	if metrics == nil {
		return nil, nil
	}
	counts := []*int64{
		metrics.ViewCount,
		metrics.LikeCount,
		metrics.CommentCount,
		metrics.ShareCount,
		metrics.CollectCount,
	}
	for _, value := range counts {
		if value != nil && *value < 0 {
			return nil, ErrInvalidMetrics
		}
	}
	if metrics.CapturedAt != nil && *metrics.CapturedAt < 0 {
		return nil, ErrInvalidMetrics
	}
	for key, value := range metrics.PlatformMetrics {
		if value < 0 || !platformMetricAllowed(platform, key) {
			return nil, ErrInvalidMetrics
		}
	}
	if !contentMetricsObserved(metrics) {
		return nil, nil
	}

	normalized := *metrics
	normalized.PlatformMetrics = cloneMetricMap(metrics.PlatformMetrics)
	return &normalized, nil
}

func ContentMetricsMissingExpected(platform Platform, metrics *ContentMetrics) bool {
	if metrics == nil || metrics.LikeCount == nil || metrics.CommentCount == nil || metrics.ShareCount == nil || metrics.CollectCount == nil {
		return true
	}
	if platform != PlatformBilibili {
		return false
	}
	if metrics.ViewCount == nil {
		return true
	}
	if _, ok := metrics.PlatformMetrics[PlatformMetricCoinCount]; !ok {
		return true
	}
	_, ok := metrics.PlatformMetrics[PlatformMetricDanmakuCount]
	return !ok
}

func contentMetricsObserved(metrics *ContentMetrics) bool {
	return metrics != nil && (metrics.ViewCount != nil || metrics.LikeCount != nil || metrics.CommentCount != nil || metrics.ShareCount != nil || metrics.CollectCount != nil || len(metrics.PlatformMetrics) > 0)
}

func platformMetricAllowed(platform Platform, key string) bool {
	if platform != PlatformBilibili {
		return false
	}
	return key == PlatformMetricCoinCount || key == PlatformMetricDanmakuCount
}

func cloneMetricMap(metrics map[string]int64) map[string]int64 {
	if len(metrics) == 0 {
		return nil
	}
	cloned := make(map[string]int64, len(metrics))
	for key, value := range metrics {
		cloned[key] = value
	}
	return cloned
}

type MediaURLVariant struct {
	VariantID       string
	RenditionID     string
	DeliveryGroupID string
	URL             string
	Source          string
	Quality         string
	FormatID        string
	MimeType        string
	Codec           string
	Width           int32
	Height          int32
	DurationMS      int64
	IsPrimary       bool
	Watermarked     *bool
	Lossy           *bool
	ExpiresAt       int64
	FileSizeBytes   int64
	FPS             float64
	BitrateBPS      int64
	Filename        string
}

type ContentMedia struct {
	MediaID     string
	Position    int32
	MediaType   MediaType
	Role        MediaRole
	PairID      string
	Width       int32
	Height      int32
	DurationMS  int64
	MimeType    string
	Format      string
	Quality     string
	Watermarked *bool
	Lossy       *bool
	URLVariants []MediaURLVariant
}

type ResolvedContent struct {
	Platform          Platform
	PlatformContentID string
	CanonicalURL      string
	ContentKind       ContentKind
	PrimaryMediaType  MediaType
	HasLivePhoto      bool
	Title             string
	Body              string
	FusedText         string
	Topics            []string
	Mentions          []string
	Author            *ContentAuthor
	Metrics           *ContentMetrics
	PublishedAt       int64
	PlatformUpdatedAt int64
	ParseStatus       ParseStatus
	Media             []ContentMedia
	PlatformExtra     map[string]any
	Warnings          []string
}

// ContentResolver is the canonical platform adapter boundary. Platform-specific
// implementations switch to it in VP-10 Tasks 7 and 8.
type ContentResolver interface {
	Resolve(context.Context, Input) (ResolvedContent, error)
}
