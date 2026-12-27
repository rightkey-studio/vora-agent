package bilibili

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"vora-agent/content-resolver/internal/adapter"
	safeclient "vora-agent/content-resolver/internal/client"
)

var _ adapter.ContentResolver = (*ContentAdapter)(nil)

const (
	WarningMissingTitle     = "missing_title"
	WarningMissingBody      = "missing_body"
	WarningMissingAuthor    = "missing_author"
	WarningMissingMetrics   = "missing_metrics"
	WarningCoverUnavailable = "cover_unavailable"
)

// ContentAdapter exposes Bilibili's video-only resolver through the canonical
// VP-10 content boundary.
type ContentAdapter struct {
	client *Client
}

// NewContentAdapter constructs the canonical Bilibili content resolver.
func NewContentAdapter(client *Client) *ContentAdapter {
	if client == nil {
		client = NewClient()
	}
	return &ContentAdapter{client: client}
}

// Resolve maps one Bilibili video page to one logical primary VIDEO media.
func (a *ContentAdapter) Resolve(ctx context.Context, input adapter.Input) (adapter.ResolvedContent, error) {
	if a == nil || a.client == nil {
		return adapter.ResolvedContent{}, errors.New("bilibili: content adapter is unavailable")
	}
	rawURL := firstNonEmpty(input.CanonicalURL, input.URL, input.RawInput)
	if rawURL == "" {
		return adapter.ResolvedContent{}, errors.New("bilibili: input url is required")
	}
	pageURL, err := a.client.expandPageURL(ctx, rawURL)
	if err != nil {
		return adapter.ResolvedContent{}, err
	}
	if !safeclient.AllowedURL(pageURL, a.client.pageDomains(), a.client.AllowPrivateNetworks) {
		return adapter.ResolvedContent{}, errors.New("bilibili: blocked page host")
	}
	bvid := extractBVID(pageURL)
	if bvid == "" {
		return adapter.ResolvedContent{}, errors.New("bilibili: bvid is required")
	}
	view, err := a.client.fetchView(ctx, bvid)
	if err != nil {
		return adapter.ResolvedContent{}, err
	}
	if strings.TrimSpace(view.BVID) != "" {
		bvid = view.BVID
	}
	page, err := selectPage(pageURL, view.Pages)
	if err != nil {
		return adapter.ResolvedContent{}, err
	}
	cid := page.CID
	canonicalURL := canonicalVideoURL(bvid, pageURL)
	probed, err := a.client.collectProbedPlayVariants(ctx, bvid, cid, canonicalURL)
	if err != nil {
		return adapter.ResolvedContent{}, err
	}

	mediaID := fmt.Sprintf("bilibili:%s:cid:%d:video:primary", bvid, cid)
	// The work's own duration adds up all its parts; this is one of them.
	duration := page.Duration
	if duration <= 0 {
		duration = view.Duration
	}
	durationMS := int64(duration) * 1000
	variants := make([]adapter.MediaURLVariant, 0, len(probed))
	for index, candidate := range probed {
		formatID := "qn_" + candidate.QN
		format := formatForContentType(candidate.ContentType)
		variants = append(variants, adapter.MediaURLVariant{
			VariantID:       contentPlayVariantID(mediaID, candidate),
			RenditionID:     bilibiliRenditionID(mediaID, candidate),
			DeliveryGroupID: bilibiliDeliveryGroupID(mediaID, candidate),
			URL:             candidate.MediaURL,
			Source:          "bilibili_playurl",
			Quality:         candidate.Label,
			FormatID:        formatID,
			MimeType:        candidate.ContentType,
			Width:           candidate.Width,
			Height:          candidate.Height,
			DurationMS:      durationMS,
			IsPrimary:       index == 0,
			FileSizeBytes:   candidate.FileSizeBytes,
			Filename:        contentFilename(bvid, view.Title, format),
		})
	}
	primary := variants[0]
	media := adapter.ContentMedia{
		MediaID:     mediaID,
		Position:    0,
		MediaType:   adapter.MediaTypeVideo,
		Role:        adapter.MediaRolePrimary,
		Width:       primary.Width,
		Height:      primary.Height,
		DurationMS:  durationMS,
		MimeType:    primary.MimeType,
		Format:      formatForContentType(primary.MimeType),
		Quality:     primary.Quality,
		URLVariants: variants,
	}

	title := strings.TrimSpace(view.Title)
	body := strings.TrimSpace(view.Desc)
	author := contentAuthor(view.Owner)
	metrics := contentMetrics(view.Stat)
	metrics, metricsErr := adapter.NormalizeContentMetrics(adapter.PlatformBilibili, metrics)
	var warnings []string
	if title == "" {
		warnings = append(warnings, WarningMissingTitle)
	}
	if body == "" {
		warnings = append(warnings, WarningMissingBody)
	}
	if author == nil {
		warnings = append(warnings, WarningMissingAuthor)
	}
	if metricsErr != nil {
		warnings = append(warnings, adapter.WarningInvalidMetrics)
	} else if contentMetricsIncomplete(view.Stat) {
		warnings = append(warnings, WarningMissingMetrics)
	}
	mediaItems := []adapter.ContentMedia{media}
	if coverURL := strings.TrimSpace(view.Pic); coverURL != "" {
		coverProbe, coverErr := a.client.openImage(ctx, coverURL, canonicalURL)
		if coverErr != nil {
			warnings = append(warnings, WarningCoverUnavailable)
		} else {
			coverMediaID := fmt.Sprintf("bilibili:%s:image:cover", bvid)
			coverFormat := imageFormatForContentType(coverProbe.ContentType)
			coverVariant := adapter.MediaURLVariant{
				VariantID:       coverMediaID + ":variant:view-pic",
				RenditionID:     coverMediaID + ":rendition:view-pic",
				DeliveryGroupID: coverMediaID + ":delivery:view-pic",
				URL:             coverURL,
				Source:          "bilibili_view_pic",
				Quality:         "PLATFORM_COVER",
				FormatID:        "view_pic",
				MimeType:        coverProbe.ContentType,
				IsPrimary:       true,
				FileSizeBytes:   coverProbe.FileSizeBytes,
				Filename:        "bilibili_" + bvid + "_cover." + coverFormat,
			}
			mediaItems = []adapter.ContentMedia{{
				MediaID: coverMediaID, Position: 0, MediaType: adapter.MediaTypeImage, Role: adapter.MediaRoleCover,
				MimeType: coverProbe.ContentType, Format: coverFormat, Quality: "PLATFORM_COVER", URLVariants: []adapter.MediaURLVariant{coverVariant},
			}, media}
		}
	}
	platformExtra := map[string]any{"cid": cid}
	if view.AID > 0 {
		platformExtra["aid"] = view.AID
	}
	return adapter.ResolvedContent{
		Platform:          adapter.PlatformBilibili,
		PlatformContentID: bvid,
		CanonicalURL:      canonicalURL,
		ContentKind:       adapter.ContentKindVideo,
		PrimaryMediaType:  adapter.MediaTypeVideo,
		Title:             title,
		Body:              body,
		FusedText:         fusedText(title, body),
		Author:            author,
		Metrics:           metrics,
		PublishedAt:       view.Pubdate,
		ParseStatus:       adapter.ParseStatusReady,
		Media:             mediaItems,
		PlatformExtra:     platformExtra,
		Warnings:          warnings,
	}, nil
}

func bilibiliDeliveryGroupID(mediaID string, variant probedPlayVariant) string {
	format := formatForContentType(variant.ContentType)
	if format == "" {
		return ""
	}
	return fmt.Sprintf("%s:delivery:qn:%s:item:%d:format:%s", mediaID, variant.QN, variant.DurlIndex, format)
}

func bilibiliRenditionID(mediaID string, variant probedPlayVariant) string {
	format := formatForContentType(variant.ContentType)
	return fmt.Sprintf("%s:rendition:qn:%s:item:%d:format:%s", mediaID, variant.QN, variant.DurlIndex, format)
}

func contentAuthor(owner ownerData) *adapter.ContentAuthor {
	authorID := ""
	profileURL := ""
	if owner.Mid > 0 {
		authorID = strconv.FormatInt(owner.Mid, 10)
		profileURL = "https://space.bilibili.com/" + authorID
	}
	if authorID == "" && strings.TrimSpace(owner.Name) == "" && strings.TrimSpace(owner.Face) == "" {
		return nil
	}
	return &adapter.ContentAuthor{
		PlatformAuthorID: authorID,
		Nickname:         owner.Name,
		AvatarURL:        owner.Face,
		ProfileURL:       profileURL,
	}
}

func contentMetrics(stat statData) *adapter.ContentMetrics {
	if stat.View == nil && stat.Like == nil && stat.Reply == nil && stat.Share == nil && stat.Favorite == nil && stat.Coin == nil && stat.Danmaku == nil {
		return nil
	}
	platformMetrics := make(map[string]int64, 2)
	if stat.Coin != nil {
		platformMetrics[adapter.PlatformMetricCoinCount] = *stat.Coin
	}
	if stat.Danmaku != nil {
		platformMetrics[adapter.PlatformMetricDanmakuCount] = *stat.Danmaku
	}
	return &adapter.ContentMetrics{
		ViewCount:       stat.View,
		LikeCount:       stat.Like,
		CommentCount:    stat.Reply,
		ShareCount:      stat.Share,
		CollectCount:    stat.Favorite,
		PlatformMetrics: platformMetrics,
	}
}

func contentMetricsIncomplete(stat statData) bool {
	return stat.View == nil || stat.Like == nil || stat.Reply == nil || stat.Share == nil || stat.Favorite == nil || stat.Coin == nil || stat.Danmaku == nil
}

func fusedText(title, body string) string {
	parts := make([]string, 0, 2)
	for _, value := range []string{title, body} {
		if value = strings.TrimSpace(value); value != "" {
			parts = append(parts, value)
		}
	}
	return strings.Join(parts, "\n")
}

func formatForContentType(contentType string) string {
	switch strings.ToLower(strings.TrimSpace(contentType)) {
	case "video/mp4":
		return "mp4"
	case "video/webm":
		return "webm"
	case "video/x-flv":
		return "flv"
	case "video/mp2t":
		return "ts"
	default:
		return ""
	}
}

func imageFormatForContentType(contentType string) string {
	switch strings.ToLower(strings.TrimSpace(contentType)) {
	case "image/jpeg":
		return "jpg"
	case "image/png":
		return "png"
	case "image/webp":
		return "webp"
	case "image/heic", "image/heif":
		return "heic"
	default:
		return "img"
	}
}

func contentFilename(videoID, title, format string) string {
	base := strings.TrimSuffix(filename(videoID, title), ".mp4")
	if format == "" {
		return base
	}
	return base + "." + format
}
