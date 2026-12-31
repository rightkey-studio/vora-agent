package douyin

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	platformadapter "vora-agent/content-resolver/internal/adapter"
)

const (
	maxMediaPerContent      = 50
	WarningMissingTitle     = "missing_title"
	WarningMissingBody      = "missing_body"
	WarningMissingAuthor    = "missing_author"
	WarningMissingMetrics   = "missing_metrics"
	WarningPartialMedia     = "partial_media"
	WarningPartialLivePair  = "partial_live_pair"
	WarningCoverUnavailable = "cover_unavailable"
)

var ErrTooManyMedia = errors.New("douyin: too many media")

type canonicalCandidate struct {
	FormatID      string
	BaseFormatID  string
	Source        string
	Quality       string
	URL           string
	Watermarked   *bool
	Lossy         *bool
	Codec         string
	Width         int32
	Height        int32
	FPS           float64
	BitrateBPS    int64
	FileSizeBytes int64
}

type probedCanonicalVariant struct {
	variant       platformadapter.MediaURLVariant
	redirectCount int
	duration      time.Duration
}

// ResolveContent 通过 Douyin 页面解析统一内容模型；普通视频在页面候选失效时会尝试 app detail。
func (c *Client) ResolveContent(ctx context.Context, rawInput string) (platformadapter.ResolvedContent, error) {
	item, referer, err := c.FetchItem(ctx, rawInput)
	if err != nil {
		return platformadapter.ResolvedContent{}, err
	}
	content, resolveErr := c.resolveContentFromItem(ctx, item, referer)
	if resolveErr == nil || len(item.Images) > 0 || item.ID == "" {
		return content, resolveErr
	}
	appItem, err := c.FetchAppDetailItem(ctx, item.ID)
	if err != nil {
		return content, errors.New("douyin: content media unavailable")
	}
	appItem = mergeItemMetadata(appItem, item)
	resolved, err := c.resolveContentFromItem(ctx, appItem, CanonicalURL(appItem))
	if err != nil {
		return content, errors.New("douyin: content media unavailable")
	}
	return resolved, nil
}

func (c *Client) resolveContentFromItem(ctx context.Context, item Item, referer string) (platformadapter.ResolvedContent, error) {
	content := contentMetadata(item)
	if content.CanonicalURL == "" {
		return content, errors.New("douyin: invalid content id")
	}
	referer = content.CanonicalURL
	if len(item.Images) > 0 {
		if err := c.resolveImageContent(ctx, item, referer, &content); err != nil {
			content.ParseStatus = platformadapter.ParseStatusPartial
			return content, err
		}
	} else {
		if err := c.resolveVideoContent(ctx, item, referer, &content); err != nil {
			content.ParseStatus = platformadapter.ParseStatusPartial
			return content, err
		}
	}
	if content.ParseStatus != platformadapter.ParseStatusPartial {
		content.ParseStatus = platformadapter.ParseStatusReady
	}
	return content, nil
}

func contentMetadata(item Item) platformadapter.ResolvedContent {
	content := platformadapter.ResolvedContent{
		Platform:          platformadapter.PlatformDouyin,
		PlatformContentID: item.ID,
		CanonicalURL:      CanonicalURL(item),
		ContentKind:       platformadapter.ContentKindVideo,
		PrimaryMediaType:  platformadapter.MediaTypeVideo,
		Title:             strings.TrimSpace(item.Title),
		Body:              strings.TrimSpace(item.Body),
		Topics:            append([]string(nil), item.Topics...),
		Mentions:          append([]string(nil), item.Mentions...),
		ParseStatus:       platformadapter.ParseStatusReady,
	}
	if content.Title == "" {
		content.Warnings = appendWarning(content.Warnings, WarningMissingTitle)
	}
	if content.Body == "" {
		content.Warnings = appendWarning(content.Warnings, WarningMissingBody)
	}
	content.FusedText = fusedText(content.Title, content.Body)
	if item.AuthorID == "" && item.Author == "" {
		content.Warnings = appendWarning(content.Warnings, WarningMissingAuthor)
	} else {
		content.Author = &platformadapter.ContentAuthor{
			PlatformAuthorID: item.AuthorID,
			Nickname:         item.Author,
			AvatarURL:        item.AuthorAvatarURL,
			ProfileURL:       item.AuthorProfileURL,
		}
	}
	if item.Metrics != nil {
		content.Metrics = &platformadapter.ContentMetrics{
			LikeCount: item.Metrics.LikeCount, CommentCount: item.Metrics.CommentCount,
			ShareCount: item.Metrics.ShareCount, CollectCount: item.Metrics.CollectCount,
		}
	}
	normalizedMetrics, metricsErr := platformadapter.NormalizeContentMetrics(platformadapter.PlatformDouyin, content.Metrics)
	switch {
	case metricsErr != nil:
		content.Metrics = nil
		content.Warnings = appendWarning(content.Warnings, platformadapter.WarningInvalidMetrics)
	case platformadapter.ContentMetricsMissingExpected(platformadapter.PlatformDouyin, normalizedMetrics):
		content.Metrics = normalizedMetrics
		content.Warnings = appendWarning(content.Warnings, WarningMissingMetrics)
	default:
		content.Metrics = normalizedMetrics
	}
	if !item.CreateTime.IsZero() {
		content.PublishedAt = item.CreateTime.Unix()
	}
	if item.AwemeType != 0 {
		content.PlatformExtra = map[string]any{"aweme_type": item.AwemeType}
	}
	return content
}

func (c *Client) resolveVideoContent(ctx context.Context, item Item, referer string, content *platformadapter.ResolvedContent) error {
	content.ContentKind = platformadapter.ContentKindVideo
	content.PrimaryMediaType = platformadapter.MediaTypeVideo
	candidates := canonicalVideoCandidates(item)
	mediaID := stableMediaID(item.ID, item.ID, 0, platformadapter.MediaTypeVideo, platformadapter.MediaRolePrimary)
	variants, dropped := c.probeCanonicalCandidates(ctx, candidates, referer, mediaID, platformadapter.MediaTypeVideo, int32(item.Width), int32(item.Height), item.DurationMS, item.FPS, Filename(item))
	if len(variants) == 0 {
		content.Warnings = appendWarning(content.Warnings, WarningPartialMedia)
		return errors.New("douyin: no safe video media available")
	}
	if dropped > 0 {
		content.Warnings = appendWarning(content.Warnings, WarningPartialMedia)
	}
	primary := platformadapter.ContentMedia{
		MediaID: mediaID, Position: 0, MediaType: platformadapter.MediaTypeVideo,
		Role: platformadapter.MediaRolePrimary, Width: int32(item.Width), Height: int32(item.Height),
		DurationMS: item.DurationMS, MimeType: variants[0].MimeType, Format: mediaFormat(variants[0].MimeType),
		Watermarked: cloneBool(variants[0].Watermarked), URLVariants: variants,
	}
	content.Media = []platformadapter.ContentMedia{primary}
	if coverURL := cleanPlayURL(item.CoverURL); coverURL != "" {
		coverMediaID := stableMediaID(item.ID, "", 0, platformadapter.MediaTypeImage, platformadapter.MediaRoleCover)
		coverVariants, _ := c.probeCanonicalCandidates(ctx, []canonicalCandidate{{
			FormatID: "video_cover", BaseFormatID: "video_cover", Source: "douyin_video_cover", Quality: "PLATFORM_COVER", URL: coverURL,
		}}, referer, coverMediaID, platformadapter.MediaTypeImage, int32(item.Width), int32(item.Height), 0, 0, imageFilename(item.ID+"_cover", 0))
		if len(coverVariants) == 0 {
			content.Warnings = appendWarning(content.Warnings, WarningCoverUnavailable)
		} else {
			content.Media = []platformadapter.ContentMedia{{
				MediaID: coverMediaID, Position: 0, MediaType: platformadapter.MediaTypeImage,
				Role: platformadapter.MediaRoleCover, Width: int32(item.Width), Height: int32(item.Height),
				MimeType: coverVariants[0].MimeType, Format: mediaFormat(coverVariants[0].MimeType), Quality: "PLATFORM_COVER",
				URLVariants: coverVariants,
			}, primary}
		}
	}
	return nil
}

func (c *Client) resolveImageContent(ctx context.Context, item Item, referer string, content *platformadapter.ResolvedContent) error {
	content.ContentKind = platformadapter.ContentKindImageNote
	content.PrimaryMediaType = platformadapter.MediaTypeImage
	if logicalMediaCount(item) > maxMediaPerContent {
		return fmt.Errorf("%w: max %d", ErrTooManyMedia, maxMediaPerContent)
	}
	originalCount := 0
	for index, image := range item.Images {
		position := int32(index)
		isLive := image.IsLivePhoto
		platformImageID := image.ID
		if image.SyntheticID {
			platformImageID = ""
		}
		role := platformadapter.MediaRoleVora
		pairID := ""
		if index == 0 {
			role = platformadapter.MediaRolePrimary
		}
		if isLive {
			role = platformadapter.MediaRoleLiveStill
			pairID = stablePairID(item.ID, platformImageID, index)
		}
		mediaID := stableMediaID(item.ID, platformImageID, position, platformadapter.MediaTypeImage, role)
		variants, dropped := c.probeCanonicalCandidates(ctx, imageCandidates(image.URLVariants), referer, mediaID, platformadapter.MediaTypeImage, int32(image.Width), int32(image.Height), 0, 0, imageFilename(item.ID, index))
		if dropped > 0 {
			content.Warnings = appendWarning(content.Warnings, WarningPartialMedia)
		}
		if len(variants) == 0 {
			content.ParseStatus = platformadapter.ParseStatusPartial
			content.Warnings = appendWarning(content.Warnings, WarningPartialMedia)
			if isLive {
				content.Warnings = appendWarning(content.Warnings, WarningPartialLivePair)
			}
			continue
		}
		originalCount++
		content.Media = append(content.Media, platformadapter.ContentMedia{
			MediaID: mediaID, Position: position, MediaType: platformadapter.MediaTypeImage,
			Role: role, PairID: pairID, Width: int32(image.Width), Height: int32(image.Height),
			MimeType: variants[0].MimeType, Format: mediaFormat(variants[0].MimeType), Watermarked: cloneBool(variants[0].Watermarked), URLVariants: variants,
		})
		if !isLive {
			continue
		}
		motionPlatformID := ""
		if platformImageID != "" {
			motionPlatformID = platformImageID + "-motion"
		}
		motionID := stableMediaID(item.ID, motionPlatformID, position, platformadapter.MediaTypeVideo, platformadapter.MediaRoleLiveMotion)
		motionWidth := image.MotionWidth
		if motionWidth == 0 {
			motionWidth = image.Width
		}
		motionHeight := image.MotionHeight
		if motionHeight == 0 {
			motionHeight = image.Height
		}
		motion, motionDropped := c.probeCanonicalCandidates(ctx, playCandidates(image.MotionCandidates), referer, motionID, platformadapter.MediaTypeVideo, int32(motionWidth), int32(motionHeight), image.MotionDurationMS, image.MotionFPS, liveFilename(item.ID, index))
		if motionDropped > 0 {
			content.Warnings = appendWarning(content.Warnings, WarningPartialMedia)
		}
		if len(motion) == 0 {
			content.ParseStatus = platformadapter.ParseStatusPartial
			content.Warnings = appendWarning(content.Warnings, WarningPartialLivePair)
			continue
		}
		content.Media = append(content.Media, platformadapter.ContentMedia{
			MediaID: motionID, Position: position, MediaType: platformadapter.MediaTypeVideo,
			Role: platformadapter.MediaRoleLiveMotion, PairID: pairID,
			Width: int32(motionWidth), Height: int32(motionHeight), DurationMS: image.MotionDurationMS,
			MimeType: motion[0].MimeType, Format: mediaFormat(motion[0].MimeType), Watermarked: cloneBool(motion[0].Watermarked), URLVariants: motion,
		})
		content.HasLivePhoto = true
	}
	if originalCount == 0 {
		return errors.New("douyin: no safe original image media available")
	}
	previewID := stableMediaID(item.ID, item.ID+"-derived-preview", 0, platformadapter.MediaTypeVideo, platformadapter.MediaRoleDerivedPreview)
	preview, dropped := c.probeCanonicalCandidates(ctx, playCandidates(item.VideoURLVariants), referer, previewID, platformadapter.MediaTypeVideo, int32(item.Width), int32(item.Height), item.DurationMS, item.FPS, liveFilename(item.ID, 0))
	if dropped > 0 {
		content.Warnings = appendWarning(content.Warnings, WarningPartialMedia)
	}
	if len(preview) > 0 {
		content.Media = append(content.Media, platformadapter.ContentMedia{
			MediaID: previewID, Position: 0, MediaType: platformadapter.MediaTypeVideo,
			Role: platformadapter.MediaRoleDerivedPreview, Width: int32(item.Width), Height: int32(item.Height),
			DurationMS: item.DurationMS, MimeType: preview[0].MimeType, Format: mediaFormat(preview[0].MimeType),
			Watermarked: cloneBool(preview[0].Watermarked), URLVariants: preview,
		})
	}
	return nil
}

func (c *Client) probeCanonicalCandidates(ctx context.Context, candidates []canonicalCandidate, referer, mediaID string, mediaType platformadapter.MediaType, width, height int32, durationMS int64, fps float64, filename string) ([]platformadapter.MediaURLVariant, int) {
	probedVariants := make([]probedCanonicalVariant, 0, len(candidates))
	seen := make(map[string]struct{})
	seenVariantIDs := make(map[string]struct{})
	dropped := 0
	for _, candidate := range candidates {
		candidate.URL = cleanPlayURL(candidate.URL)
		if candidate.URL == "" {
			dropped++
			continue
		}
		if _, ok := seen[candidate.URL]; ok {
			continue
		}
		seen[candidate.URL] = struct{}{}
		var probeErr error
		var fileSize int64
		var contentType string
		var redirectCount int
		var probeDuration time.Duration
		if mediaType == platformadapter.MediaTypeImage {
			probe, err := c.probeImage(ctx, candidate.URL, referer)
			probeErr = err
			fileSize = probe.FileSizeBytes
			contentType = probe.ContentType
			redirectCount = probe.RedirectCount
			probeDuration = probe.Duration
		} else {
			probe, err := c.probeMedia(ctx, candidate.URL, referer)
			probeErr = err
			fileSize = probe.FileSizeBytes
			contentType = probe.ContentType
			redirectCount = probe.RedirectCount
			probeDuration = probe.Duration
		}
		if probeErr != nil {
			dropped++
			continue
		}
		source := strings.TrimSpace(candidate.Source)
		if source == "" {
			source = "douyin"
		}
		formatID := ""
		if strings.TrimSpace(candidate.FormatID) != "" {
			formatID = safeFormatID(candidate.FormatID)
		}
		candidateWidth, candidateHeight := candidate.Width, candidate.Height
		if candidateWidth <= 0 {
			candidateWidth = width
		}
		if candidateHeight <= 0 {
			candidateHeight = height
		}
		candidateFPS := candidate.FPS
		if candidateFPS <= 0 {
			candidateFPS = fps
		}
		if candidate.FileSizeBytes > 0 {
			fileSize = candidate.FileSizeBytes
		}
		variantID := stableVariantID(mediaID, strings.TrimSpace(candidate.FormatID), source, candidate.Quality, candidateWidth, candidateHeight, contentType)
		if _, ok := seenVariantIDs[variantID]; ok {
			continue
		}
		seenVariantIDs[variantID] = struct{}{}
		renditionFormatID := candidate.BaseFormatID
		if strings.TrimSpace(renditionFormatID) == "" {
			renditionFormatID = candidate.FormatID
		}
		probedVariants = append(probedVariants, probedCanonicalVariant{
			variant: platformadapter.MediaURLVariant{
				VariantID:       variantID,
				RenditionID:     stableRenditionID(mediaID, renditionFormatID, candidate.Quality, mediaType, candidateWidth, candidateHeight, durationMS, contentType, candidate.Codec, candidate.BitrateBPS),
				DeliveryGroupID: stableDeliveryGroupID(mediaID, candidate.BaseFormatID, candidate.Quality, mediaType, candidateWidth, candidateHeight, durationMS, contentType, candidate.Watermarked, candidate.Lossy),
				URL:             candidate.URL, Source: source, Quality: candidate.Quality, FormatID: formatID,
				MimeType: contentType, Codec: candidate.Codec, Width: candidateWidth, Height: candidateHeight, DurationMS: durationMS,
				Watermarked: cloneBool(candidate.Watermarked), Lossy: cloneBool(candidate.Lossy), FileSizeBytes: fileSize, FPS: candidateFPS, BitrateBPS: candidate.BitrateBPS, Filename: filenameForContentType(filename, contentType),
			},
			redirectCount: redirectCount,
			duration:      probeDuration,
		})
	}
	sortProbedVariantsWithinDeliveryGroups(probedVariants)
	variants := make([]platformadapter.MediaURLVariant, 0, len(probedVariants))
	for index := range probedVariants {
		probedVariants[index].variant.IsPrimary = index == 0
		variants = append(variants, probedVariants[index].variant)
	}
	return variants, dropped
}

func sortProbedVariantsWithinDeliveryGroups(variants []probedCanonicalVariant) {
	indicesByGroup := make(map[string][]int)
	groupOrder := make([]string, 0)
	for index := range variants {
		groupID := variants[index].variant.DeliveryGroupID
		if groupID == "" {
			continue
		}
		if _, ok := indicesByGroup[groupID]; !ok {
			groupOrder = append(groupOrder, groupID)
		}
		indicesByGroup[groupID] = append(indicesByGroup[groupID], index)
	}
	for _, groupID := range groupOrder {
		indices := indicesByGroup[groupID]
		if len(indices) < 2 {
			continue
		}
		group := make([]probedCanonicalVariant, 0, len(indices))
		for _, index := range indices {
			group = append(group, variants[index])
		}
		sort.SliceStable(group, func(i, j int) bool {
			if group[i].redirectCount != group[j].redirectCount {
				return group[i].redirectCount < group[j].redirectCount
			}
			if group[i].duration != group[j].duration {
				return group[i].duration < group[j].duration
			}
			if group[i].variant.Source != group[j].variant.Source {
				return group[i].variant.Source < group[j].variant.Source
			}
			return group[i].variant.VariantID < group[j].variant.VariantID
		})
		for position, index := range indices {
			variants[index] = group[position]
		}
	}
}

func canonicalVideoCandidates(item Item) []canonicalCandidate {
	values := PlayURLs(item)
	watermarkFree := make([]PlayURL, 0, len(values))
	for _, value := range values {
		if value.IsWatermarked || (value.Watermarked != nil && *value.Watermarked) {
			continue
		}
		watermarkFree = append(watermarkFree, value)
	}
	return playCandidates(watermarkFree)
}

func playCandidates(values []PlayURL) []canonicalCandidate {
	out := make([]canonicalCandidate, 0, len(values))
	for _, value := range values {
		baseFormatID := strings.TrimSpace(value.BaseFormatID)
		if baseFormatID == "" {
			baseFormatID = strings.TrimSpace(value.FormatID)
		}
		out = append(out, canonicalCandidate{
			FormatID: value.FormatID, BaseFormatID: baseFormatID, Source: value.Source, Quality: value.Quality, URL: value.URL,
			Watermarked: cloneBool(value.Watermarked), Lossy: cloneBool(value.Lossy), Codec: value.Codec,
			Width: int32(value.Width), Height: int32(value.Height), FPS: value.FPS, BitrateBPS: value.BitrateBPS, FileSizeBytes: value.FileSizeBytes,
		})
	}
	return out
}

func imageCandidates(values []ImageURLVariant) []canonicalCandidate {
	out := make([]canonicalCandidate, 0, len(values))
	for _, value := range values {
		out = append(out, canonicalCandidate{FormatID: value.FormatID, Source: value.Source, Quality: value.Quality, URL: value.URL, Watermarked: cloneBool(value.Watermarked)})
	}
	return out
}

func appendWarning(warnings []string, value string) []string {
	for _, warning := range warnings {
		if warning == value {
			return warnings
		}
	}
	return append(warnings, value)
}

func fusedText(title, body string) string {
	if title == "" {
		return body
	}
	if body == "" || body == title {
		return title
	}
	return title + "\n" + body
}

func stableMediaID(contentID, platformMediaID string, position int32, mediaType platformadapter.MediaType, role platformadapter.MediaRole) string {
	if platformMediaID = safePlatformMediaID(platformMediaID); platformMediaID != "" {
		return "douyin:media:" + platformMediaID
	}
	identity := fmt.Sprintf("%s\x00%d\x00%d\x00%d", strings.TrimSpace(contentID), position, mediaType, role)
	return "douyin:media:generated:" + stableHash(identity)
}

func stableVariantID(mediaID, formatID, source, quality string, width, height int32, mimeType string) string {
	mediaID = strings.TrimSpace(mediaID)
	if formatID = strings.TrimSpace(formatID); formatID != "" {
		return mediaID + ":variant:format:" + safeFormatID(formatID)
	}
	identity := fmt.Sprintf(
		"%s\x00%s\x00%s\x00%d\x00%d\x00%s",
		mediaID,
		strings.TrimSpace(source),
		strings.TrimSpace(quality),
		width,
		height,
		strings.TrimSpace(mimeType),
	)
	return mediaID + ":variant:generated:" + stableHash(identity)
}

func stableRenditionID(mediaID, baseFormatID, quality string, mediaType platformadapter.MediaType, width, height int32, durationMS int64, mimeType, codec string, bitrateBPS int64) string {
	baseFormatID = normalizeRenditionFormatID(baseFormatID)
	identity := fmt.Sprintf(
		"%s\x00%s\x00%s\x00%d\x00%d\x00%d\x00%d\x00%s\x00%s\x00%d",
		strings.TrimSpace(mediaID), baseFormatID, strings.TrimSpace(quality), mediaType, width, height,
		durationMS, strings.ToLower(strings.TrimSpace(mimeType)), strings.ToLower(strings.TrimSpace(codec)), bitrateBPS,
	)
	return strings.TrimSpace(mediaID) + ":rendition:generated:" + stableHash(identity)
}

func stableDeliveryGroupID(mediaID, baseFormatID, quality string, mediaType platformadapter.MediaType, width, height int32, durationMS int64, mimeType string, watermarked, lossy *bool) string {
	baseFormatID = strings.TrimSpace(baseFormatID)
	quality = strings.TrimSpace(quality)
	mimeType = strings.ToLower(strings.TrimSpace(mimeType))
	codec := douyinCodecForBaseFormatID(baseFormatID)
	if mediaType != platformadapter.MediaTypeVideo || baseFormatID == "" || quality == "" || !strings.HasPrefix(mimeType, "video/") || codec == "" || watermarked == nil || lossy == nil {
		return ""
	}
	identity := fmt.Sprintf(
		"%s\x00%s\x00%s\x00%s\x00%d\x00%d\x00%d\x00%d\x00%s\x00%t\x00%t",
		strings.TrimSpace(mediaID),
		baseFormatID,
		codec,
		quality,
		mediaType,
		width,
		height,
		durationMS,
		mimeType,
		*watermarked,
		*lossy,
	)
	return strings.TrimSpace(mediaID) + ":delivery:generated:" + stableHash(identity)
}

func douyinCodecForBaseFormatID(baseFormatID string) string {
	baseFormatID = strings.ToLower(strings.TrimSpace(baseFormatID))
	switch {
	case strings.Contains(baseFormatID, "h264"):
		return "h264"
	case strings.Contains(baseFormatID, "h265"):
		return "h265"
	default:
		return ""
	}
}

func stablePairID(contentID, platformMediaID string, position int) string {
	if platformMediaID = safePlatformMediaID(platformMediaID); platformMediaID != "" {
		return "douyin:pair:" + platformMediaID
	}
	return "douyin:pair:generated:" + stableHash(fmt.Sprintf("%s\x00%d", strings.TrimSpace(contentID), position))
}

func imageFilename(contentID string, position int) string {
	return fmt.Sprintf("douyin_%s_%02d.jpg", contentID, position+1)
}

func liveFilename(contentID string, position int) string {
	return fmt.Sprintf("douyin_%s_live_%02d.mp4", contentID, position+1)
}

func cloneBool(value *bool) *bool {
	if value == nil {
		return nil
	}
	copy := *value
	return &copy
}

func logicalMediaCount(item Item) int {
	count := 0
	for _, image := range item.Images {
		count++
		if image.IsLivePhoto && len(image.MotionCandidates) > 0 {
			count++
		}
	}
	if len(item.VideoURLVariants) > 0 {
		count++
	}
	return count
}

func safePlatformMediaID(value string) string {
	value = strings.TrimSpace(value)
	if value == "" || len(value) > 256 {
		return ""
	}
	lower := strings.ToLower(value)
	if strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://") || strings.ContainsAny(value, "?#") {
		return ""
	}
	for _, char := range value {
		if (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z') || (char >= '0' && char <= '9') || char == '.' || char == '_' || char == '-' {
			continue
		}
		return "encoded-" + stableHash(value)
	}
	return value
}

func stableHash(value string) string {
	sum := sha256.Sum256([]byte(value))
	return hex.EncodeToString(sum[:])
}

func mediaFormat(contentType string) string {
	switch contentType {
	case "image/jpeg":
		return "jpeg"
	case "image/png":
		return "png"
	case "image/webp":
		return "webp"
	case "image/heic", "image/heif":
		return "heic"
	case "video/mp4":
		return "mp4"
	case "video/quicktime":
		return "mov"
	default:
		return ""
	}
}

func filenameForContentType(filename, contentType string) string {
	extension := mediaFormat(contentType)
	if extension == "" {
		return filename
	}
	return strings.TrimSuffix(filename, filenameExtension(filename)) + "." + extension
}

func filenameExtension(filename string) string {
	index := strings.LastIndexByte(filename, '.')
	if index <= strings.LastIndexByte(filename, '/') {
		return ""
	}
	return filename[index:]
}
