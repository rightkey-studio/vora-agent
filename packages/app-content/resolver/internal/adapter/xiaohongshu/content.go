package xiaohongshu

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strings"

	"vora-agent/content-resolver/internal/adapter"
	safeclient "vora-agent/content-resolver/internal/client"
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

var ErrTooManyMedia = errors.New("xiaohongshu: too many media")

var ErrContentUnavailable = errors.New("xiaohongshu: content is unavailable or access restricted")

type ContentAdapter struct {
	client *Client
}

type xhsCandidate struct {
	FormatID     string
	RenditionKey string
	Source       string
	Quality      string
	URL          string
	Codec        string
	Width        int32
	Height       int32
	Duration     int64
	Size         int64
	FPS          float64
	Watermarked  *bool
}

// 小红书按文件 key 提供的原始上传文件：不带样式处理，也就没有平台叠加的 Logo 和作者水印。
const (
	xhsOriginalImageBase = "https://sns-img-bd.xhscdn.com/"
	xhsOriginalVideoBase = "https://sns-video-bd.xhscdn.com/"
)

var xhsFileKeyRE = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_\-./]{9,200}$`)

func xhsSafeFileKey(key string) string {
	key = strings.Trim(strings.TrimSpace(key), "/")
	if !xhsFileKeyRE.MatchString(key) || strings.Contains(key, "..") {
		return ""
	}
	return key
}

// xhsImageFileKey 返回图片的文件 key：优先 fileId，否则从样式图地址 /{时间}/{签名}/{key}!{样式} 中取出。
func xhsImageFileKey(image xhsImage) string {
	if key := xhsSafeFileKey(image.FileID); key != "" {
		return key
	}
	for _, raw := range []string{image.URLDefault, image.URLPre} {
		parsed, err := url.Parse(strings.TrimSpace(raw))
		if err != nil || parsed.Path == "" || !strings.HasSuffix(strings.ToLower(parsed.Hostname()), ".xhscdn.com") {
			continue
		}
		path := strings.TrimPrefix(parsed.Path, "/")
		if i := strings.IndexByte(path, '!'); i >= 0 {
			path = path[:i]
		}
		parts := strings.Split(path, "/")
		if len(parts) >= 3 && xhsDigitsRE.MatchString(parts[0]) && xhsHexRE.MatchString(parts[1]) {
			parts = parts[2:]
		}
		if key := xhsSafeFileKey(strings.Join(parts, "/")); key != "" {
			return key
		}
	}
	return ""
}

var (
	xhsDigitsRE = regexp.MustCompile(`^\d{8,14}$`)
	xhsHexRE    = regexp.MustCompile(`^[0-9a-f]{32}$`)
)

func xhsNoWatermark() *bool {
	value := false
	return &value
}

var _ adapter.ContentResolver = (*ContentAdapter)(nil)

func NewContentAdapter(client *Client) *ContentAdapter {
	if client == nil {
		client = NewClient()
	}
	return &ContentAdapter{client: client}
}

func (a *ContentAdapter) Resolve(ctx context.Context, input adapter.Input) (adapter.ResolvedContent, error) {
	if ctx == nil {
		ctx = context.Background()
	}
	rawURL := firstNonEmpty(input.URL, input.CanonicalURL, input.RawInput)
	if !validXHSInputURL(rawURL) {
		return adapter.ResolvedContent{}, errors.New("xiaohongshu: input url is invalid")
	}
	expectedID := noteIDFromURL(rawURL)
	page, finalURL, pageErr := a.client.loadPage(ctx, rawURL)
	if pageErr == nil {
		if xhsUnavailablePageURL(finalURL) {
			return adapter.ResolvedContent{}, ErrContentUnavailable
		}
		if expectedID == "" {
			expectedID = noteIDFromURL(finalURL)
		}
		note, stateErr := parseNativeNote(page, expectedID)
		if errors.Is(stateErr, ErrContentUnavailable) {
			return adapter.ResolvedContent{}, ErrContentUnavailable
		}
		if stateErr == nil {
			switch strings.ToLower(strings.TrimSpace(note.Type)) {
			case "normal":
				// invariant: normal identifies an image note; a top-level video is only a synthetic preview.
				content, err := a.resolveNativeImages(ctx, note, rawURL)
				if err != nil {
					return finalizeContent(content), err
				}
				return finalizeContent(content), nil
			case "video":
				content, err := a.resolveNativeVideo(ctx, note, rawURL)
				if err == nil {
					return finalizeContent(content), nil
				}
			default:
				if len(note.Images) > 0 {
					content, err := a.resolveNativeImages(ctx, note, rawURL)
					if err != nil {
						return finalizeContent(content), err
					}
					return finalizeContent(content), nil
				}
				if noteHasNativeVideo(note) {
					content, err := a.resolveNativeVideo(ctx, note, rawURL)
					if err == nil {
						return finalizeContent(content), nil
					}
				}
			}
		}
	}
	return a.resolveYTDLPVideo(ctx, rawURL)
}

func xhsUnavailablePageURL(rawURL string) bool {
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil {
		return false
	}
	return strings.HasPrefix(parsed.Path, "/404")
}

func (c *Client) loadPage(ctx context.Context, rawURL string) ([]byte, string, error) {
	if c.fetchPage != nil {
		return c.fetchPage(ctx, rawURL)
	}
	body, finalURL, err := c.loadPageAs(ctx, rawURL, pageUserAgent)
	if err == nil && xhsLoginPageURL(finalURL) {
		// 小红书对未登录的桌面访问会跳转到登录页；移动版页面仍然提供作品数据。
		return c.loadPageAs(ctx, rawURL, mediaUserAgent)
	}
	return body, finalURL, err
}

func xhsLoginPageURL(rawURL string) bool {
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	return err == nil && strings.HasPrefix(parsed.Path, "/login")
}

func (c *Client) loadPageAs(ctx context.Context, rawURL, userAgent string) ([]byte, string, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return nil, "", errors.New("xiaohongshu: page request is invalid")
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", "text/html,application/xhtml+xml")
	resp, err := c.httpClientForDomains(defaultPageDomains).Do(req)
	if err != nil {
		return nil, "", errors.New("xiaohongshu: page request failed")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 1024))
		return nil, "", errors.New("xiaohongshu: page request failed")
	}
	limit := c.MaxJSONBytes
	if limit <= 0 {
		limit = defaultMaxJSONSize
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, limit+1))
	if err != nil || int64(len(body)) > limit {
		return nil, "", errors.New("xiaohongshu: page response is invalid")
	}
	finalURL := rawURL
	if resp.Request != nil && resp.Request.URL != nil {
		finalURL = resp.Request.URL.String()
	}
	return body, finalURL, nil
}

func noteHasNativeVideo(note xhsNote) bool {
	if strings.EqualFold(strings.TrimSpace(note.Type), "video") {
		return true
	}
	for _, streams := range note.Video.Media.Stream {
		if len(streams) > 0 {
			return true
		}
	}
	return false
}

func (a *ContentAdapter) resolveNativeImages(ctx context.Context, note xhsNote, referer string) (adapter.ResolvedContent, error) {
	content, err := nativeContentMetadata(note)
	if err != nil {
		return adapter.ResolvedContent{}, err
	}
	content.ContentKind = adapter.ContentKindImageNote
	content.PrimaryMediaType = adapter.MediaTypeImage
	contentID := content.PlatformContentID
	logicalCount := len(note.Images)
	for _, image := range note.Images {
		if isXHSLivePhoto(image) {
			logicalCount++
		}
	}
	if logicalCount > maxMediaPerContent {
		return content, fmt.Errorf("%w: max %d", ErrTooManyMedia, maxMediaPerContent)
	}
	originals := 0
	for index, image := range note.Images {
		position := int32(index)
		platformID := firstNonEmpty(image.TraceID, image.FileID)
		role := adapter.MediaRoleVora
		if index == 0 {
			role = adapter.MediaRolePrimary
		}
		pairID := ""
		if isXHSLivePhoto(image) {
			role = adapter.MediaRoleLiveStill
			pairID = stableXHSPairID(contentID, platformID, position)
		}
		mediaID := stableXHSMediaID(contentID, platformID, position, adapter.MediaTypeImage, role)
		width, height := int32(image.Width), int32(image.Height)
		variants, dropped := a.probeCandidates(ctx, imageCandidatesFromState(image), referer, mediaID, adapter.MediaTypeImage, width, height, xhsImageFilename(contentID, index))
		if dropped > 0 {
			content.Warnings = appendXHSWarning(content.Warnings, WarningPartialMedia)
		}
		if len(variants) == 0 {
			content.ParseStatus = adapter.ParseStatusPartial
			content.Warnings = appendXHSWarning(content.Warnings, WarningPartialMedia)
			if isXHSLivePhoto(image) {
				content.Warnings = appendXHSWarning(content.Warnings, WarningPartialLivePair)
			}
			continue
		}
		originals++
		content.Media = append(content.Media, adapter.ContentMedia{
			MediaID: mediaID, Position: position, MediaType: adapter.MediaTypeImage, Role: role, PairID: pairID,
			Width: width, Height: height, MimeType: variants[0].MimeType, Format: xhsMediaFormat(variants[0].MimeType),
			Quality: variants[0].Quality, URLVariants: variants,
		})
		if !isXHSLivePhoto(image) {
			continue
		}
		motionCandidates := streamCandidates(xhsLivePhotoStreams(image), "live")
		if len(motionCandidates) == 0 {
			content.ParseStatus = adapter.ParseStatusPartial
			content.Warnings = appendXHSWarning(content.Warnings, WarningPartialLivePair)
			continue
		}
		motionPlatformID := ""
		if platformID != "" {
			motionPlatformID = platformID + "-motion"
		}
		motionID := stableXHSMediaID(contentID, motionPlatformID, position, adapter.MediaTypeVideo, adapter.MediaRoleLiveMotion)
		motionWidth, motionHeight := candidateDimensions(motionCandidates, width, height)
		motion, motionDropped := a.probeCandidates(ctx, motionCandidates, referer, motionID, adapter.MediaTypeVideo, motionWidth, motionHeight, xhsLiveFilename(contentID, index))
		if motionDropped > 0 {
			content.Warnings = appendXHSWarning(content.Warnings, WarningPartialMedia)
		}
		if len(motion) == 0 {
			content.ParseStatus = adapter.ParseStatusPartial
			content.Warnings = appendXHSWarning(content.Warnings, WarningPartialLivePair)
			continue
		}
		content.Media = append(content.Media, adapter.ContentMedia{
			MediaID: motionID, Position: position, MediaType: adapter.MediaTypeVideo, Role: adapter.MediaRoleLiveMotion, PairID: pairID,
			Width: motion[0].Width, Height: motion[0].Height, DurationMS: motion[0].DurationMS,
			MimeType: motion[0].MimeType, Format: xhsMediaFormat(motion[0].MimeType), Quality: motion[0].Quality, URLVariants: motion,
		})
		content.HasLivePhoto = true
	}
	if originals == 0 {
		return content, errors.New("xiaohongshu: no safe original image media available")
	}
	return content, nil
}

func isXHSLivePhoto(image xhsImage) bool {
	return (image.LivePhoto != nil && image.LivePhoto.present) || len(image.LiveStream) > 0
}

func xhsLivePhotoStreams(image xhsImage) map[string][]xhsStream {
	streams := make(map[string][]xhsStream)
	if image.LivePhoto != nil {
		for codec, values := range image.LivePhoto.Media.Stream {
			streams[codec] = append(streams[codec], values...)
		}
	}
	for codec, values := range image.LiveStream {
		streams[codec] = append(streams[codec], values...)
	}
	return streams
}

func (a *ContentAdapter) resolveNativeVideo(ctx context.Context, note xhsNote, referer string) (adapter.ResolvedContent, error) {
	content, err := nativeContentMetadata(note)
	if err != nil {
		return adapter.ResolvedContent{}, err
	}
	content.ContentKind = adapter.ContentKindVideo
	content.PrimaryMediaType = adapter.MediaTypeVideo
	contentID := content.PlatformContentID
	candidates := streamCandidates(note.Video.Media.Stream, "video")
	if len(candidates) == 0 {
		return content, errors.New("xiaohongshu: native video media unavailable")
	}
	platformID := firstNonEmpty(note.Video.Consumer.OriginVideoKey, contentID)
	mediaID := stableXHSMediaID(contentID, platformID, 0, adapter.MediaTypeVideo, adapter.MediaRolePrimary)
	width, height := candidateDimensions(candidates, 0, 0)
	if key := xhsSafeFileKey(note.Video.Consumer.OriginVideoKey); key != "" {
		// 原始上传视频放在最前面作为默认版本；平台转码流带 Logo 和作者水印，保留为备选。
		original := xhsCandidate{FormatID: "video-original", RenditionKey: "video-original", Source: "note_original", Quality: "ORIGINAL", URL: xhsOriginalVideoBase + key, Watermarked: xhsNoWatermark()}
		for _, stream := range candidates {
			// 与转码流是同一段视频：沿用其时长与帧率。
			if original.Duration == 0 && stream.Duration > 0 {
				original.Duration = stream.Duration
			}
			if original.FPS == 0 && stream.FPS > 0 {
				original.FPS = stream.FPS
			}
		}
		candidates = append([]xhsCandidate{original}, candidates...)
	}
	variants, dropped := a.probeCandidates(ctx, candidates, referer, mediaID, adapter.MediaTypeVideo, width, height, xhsVideoFilename(contentID))
	if dropped > 0 {
		content.Warnings = appendXHSWarning(content.Warnings, WarningPartialMedia)
	}
	if len(variants) == 0 {
		return content, errors.New("xiaohongshu: no safe video media available")
	}
	for i := range variants {
		if variants[i].Source != "note_original" {
			continue
		}
		// 原始文件常比转码流清晰（如 1080p 对 720p），不能沿用转码流的宽高；读不到时留空，不显示错误的尺寸。
		variants[i].Width, variants[i].Height = 0, 0
		if w, h, err := a.client.mp4Dimensions(ctx, variants[i].URL, referer); err == nil {
			variants[i].Width, variants[i].Height = w, h
		}
	}
	primary := adapter.ContentMedia{
		MediaID: mediaID, Position: 0, MediaType: adapter.MediaTypeVideo, Role: adapter.MediaRolePrimary,
		Width: variants[0].Width, Height: variants[0].Height, DurationMS: variants[0].DurationMS,
		MimeType: variants[0].MimeType, Format: xhsMediaFormat(variants[0].MimeType), Quality: variants[0].Quality,
		URLVariants: variants,
	}
	content.Media = []adapter.ContentMedia{primary}
	var cover xhsImage
	if len(note.Images) > 0 {
		cover = note.Images[0]
	}
	coverWidth, coverHeight := int32(cover.Width), int32(cover.Height)
	a.prependVideoCover(ctx, &content, videoCoverCandidatesFromState(cover), referer, firstNonEmpty(cover.TraceID, cover.FileID), coverWidth, coverHeight)
	return content, nil
}

func nativeContentMetadata(note xhsNote) (adapter.ResolvedContent, error) {
	noteID := safeXHSIdentifier(note.NoteID)
	if noteID == "" {
		return adapter.ResolvedContent{}, errors.New("xiaohongshu: invalid content id")
	}
	topics := make([]string, 0, len(note.Tags))
	seenTopics := make(map[string]struct{})
	for _, tag := range note.Tags {
		name := strings.TrimSpace(tag.Name)
		if name == "" {
			continue
		}
		if _, ok := seenTopics[name]; ok {
			continue
		}
		seenTopics[name] = struct{}{}
		topics = append(topics, name)
	}
	content := adapter.ResolvedContent{
		Platform: adapter.PlatformXiaohongshu, PlatformContentID: noteID,
		CanonicalURL: xhsCanonicalURL(noteID), Title: strings.TrimSpace(note.Title), Body: strings.TrimSpace(note.Description), Topics: topics,
		ParseStatus: adapter.ParseStatusReady,
	}
	if content.Title == "" {
		content.Warnings = appendXHSWarning(content.Warnings, WarningMissingTitle)
	}
	if content.Body == "" {
		content.Warnings = appendXHSWarning(content.Warnings, WarningMissingBody)
	}
	content.FusedText = xhsFusedText(content.Title, content.Body, content.Topics)
	if strings.TrimSpace(note.User.UserID) == "" && strings.TrimSpace(note.User.Nickname) == "" {
		content.Warnings = appendXHSWarning(content.Warnings, WarningMissingAuthor)
	} else {
		content.Author = &adapter.ContentAuthor{
			PlatformAuthorID: strings.TrimSpace(note.User.UserID), Nickname: strings.TrimSpace(note.User.Nickname), AvatarURL: strings.TrimSpace(note.User.Avatar),
			ProfileURL: xhsProfileURL(note.User.UserID),
		}
	}
	likeCount := rawInt64(note.InteractInfo.LikedCount)
	commentCount := rawInt64(note.InteractInfo.CommentCount)
	shareCount := rawInt64(firstRaw(note.InteractInfo.ShareCount, note.InteractInfo.SharedCount))
	collectCount := rawInt64(firstRaw(note.InteractInfo.CollectedCount, note.InteractInfo.CollectCount))
	if likeCount != nil || commentCount != nil || shareCount != nil || collectCount != nil {
		content.Metrics = &adapter.ContentMetrics{LikeCount: likeCount, CommentCount: commentCount, ShareCount: shareCount, CollectCount: collectCount}
	}
	if publishedAt := rawInt64(note.Time); publishedAt != nil {
		content.PublishedAt = normalizeUnixTimestamp(*publishedAt)
	}
	if updatedAt := rawInt64(note.LastUpdateAt); updatedAt != nil {
		content.PlatformUpdatedAt = normalizeUnixTimestamp(*updatedAt)
	}
	return content, nil
}

func imageCandidatesFromState(image xhsImage) []xhsCandidate {
	width, height := int32(image.Width), int32(image.Height)
	candidates := make([]xhsCandidate, 0, 3)
	if key := xhsImageFileKey(image); key != "" {
		candidates = append(candidates, xhsCandidate{FormatID: "original", Source: "note_original", Quality: "ORIGINAL", URL: xhsOriginalImageBase + key, Width: width, Height: height, Watermarked: xhsNoWatermark()})
	}
	if value := strings.TrimSpace(image.URLDefault); value != "" {
		candidates = append(candidates, xhsCandidate{FormatID: "default", Source: "note_state", Quality: "default", URL: value, Width: width, Height: height})
	}
	if value := strings.TrimSpace(image.URLPre); value != "" {
		candidates = append(candidates, xhsCandidate{FormatID: "preview", Source: "note_state", Quality: "preview", URL: value, Width: width, Height: height})
	}
	return candidates
}

func videoCoverCandidatesFromState(image xhsImage) []xhsCandidate {
	candidates := imageCandidatesFromState(image)
	for index := range candidates {
		candidates[index].FormatID = "video-cover-" + candidates[index].FormatID
		candidates[index].Source = "note_state_video_cover"
		candidates[index].Quality = "PLATFORM_COVER"
	}
	return candidates
}

func (a *ContentAdapter) prependVideoCover(ctx context.Context, content *adapter.ResolvedContent, candidates []xhsCandidate, referer, platformID string, width, height int32) {
	if content == nil {
		return
	}
	if len(candidates) == 0 {
		content.Warnings = appendXHSWarning(content.Warnings, WarningCoverUnavailable)
		return
	}
	mediaID := stableXHSMediaID(content.PlatformContentID, platformID, 0, adapter.MediaTypeImage, adapter.MediaRoleCover)
	variants, _ := a.probeCandidates(ctx, candidates, referer, mediaID, adapter.MediaTypeImage, width, height, xhsCoverFilename(content.PlatformContentID))
	if len(variants) == 0 {
		content.Warnings = appendXHSWarning(content.Warnings, WarningCoverUnavailable)
		return
	}
	cover := adapter.ContentMedia{
		MediaID: mediaID, Position: 0, MediaType: adapter.MediaTypeImage, Role: adapter.MediaRoleCover,
		Width: variants[0].Width, Height: variants[0].Height,
		MimeType: variants[0].MimeType, Format: xhsMediaFormat(variants[0].MimeType), Quality: "PLATFORM_COVER",
		URLVariants: variants,
	}
	content.Media = append([]adapter.ContentMedia{cover}, content.Media...)
}

func streamCandidates(streams map[string][]xhsStream, prefix string) []xhsCandidate {
	codecs := make([]string, 0, len(streams))
	for codec := range streams {
		codecs = append(codecs, codec)
	}
	sort.Strings(codecs)
	var candidates []xhsCandidate
	for _, codec := range codecs {
		for streamIndex, stream := range streams[codec] {
			baseID := fmt.Sprintf("%s-%s-%s-%d", prefix, codec, strings.ToLower(strings.TrimSpace(stream.QualityType)), streamIndex)
			base := xhsCandidate{
				FormatID: baseID + "-master", RenditionKey: baseID, Source: "note_state", Quality: strings.TrimSpace(stream.QualityType), Codec: strings.TrimSpace(codec),
				URL: strings.TrimSpace(stream.MasterURL), Width: int32(stream.Width), Height: int32(stream.Height),
				Duration: int64(stream.Duration), Size: int64(stream.Size), FPS: float64(stream.FPS),
			}
			if base.URL != "" {
				candidates = append(candidates, base)
			}
			for backupIndex, backupURL := range stream.BackupURLs {
				backup := base
				backup.FormatID = fmt.Sprintf("%s-backup-%d", baseID, backupIndex)
				backup.URL = strings.TrimSpace(backupURL)
				if backup.URL != "" {
					candidates = append(candidates, backup)
				}
			}
		}
	}
	return candidates
}

func (a *ContentAdapter) probeCandidates(ctx context.Context, candidates []xhsCandidate, referer, mediaID string, mediaType adapter.MediaType, defaultWidth, defaultHeight int32, filename string) ([]adapter.MediaURLVariant, int) {
	variants := make([]adapter.MediaURLVariant, 0, len(candidates))
	seenURLs := make(map[string]struct{})
	seenIDs := make(map[string]struct{})
	dropped := 0
	contentPrefixes := []string{"video/", "application/octet-stream"}
	if mediaType == adapter.MediaTypeImage {
		contentPrefixes = []string{"image/", "application/octet-stream"}
	}
	// 同一转码档位的主地址和备用地址是同一个文件：主地址可用时不再列出备用地址，只在主地址失败时才尝试。
	servedRenditions := make(map[string]struct{})
	for _, candidate := range candidates {
		candidate.URL = strings.TrimSpace(candidate.URL)
		if candidate.URL == "" {
			dropped++
			continue
		}
		if key := strings.TrimSpace(candidate.RenditionKey); key != "" {
			if _, ok := servedRenditions[key]; ok {
				continue
			}
		}
		if _, ok := seenURLs[candidate.URL]; ok {
			continue
		}
		seenURLs[candidate.URL] = struct{}{}
		if !safeclient.AllowedMediaURL(candidate.URL, a.client.AllowPrivateNetworks) {
			dropped++
			continue
		}
		probe, err := a.client.openTrustedMedia(ctx, candidate.URL, referer, contentPrefixes)
		if err != nil {
			dropped++
			continue
		}
		contentType := normalizedContentType(probe.ContentType)
		isOctetStream := contentType == "application/octet-stream"
		if !isOctetStream && ((mediaType == adapter.MediaTypeImage && !strings.HasPrefix(contentType, "image/")) || (mediaType == adapter.MediaTypeVideo && !strings.HasPrefix(contentType, "video/"))) {
			dropped++
			continue
		}
		width, height := candidate.Width, candidate.Height
		if width <= 0 {
			width = defaultWidth
		}
		if height <= 0 {
			height = defaultHeight
		}
		formatID := safeXHSFormatID(candidate.FormatID)
		renditionKey := safeXHSFormatID(candidate.RenditionKey)
		if renditionKey == "" {
			renditionKey = formatID
		}
		variantID := stableXHSVariantID(mediaID, formatID, candidate.Source, candidate.Quality, width, height, contentType)
		if _, ok := seenIDs[variantID]; ok {
			continue
		}
		seenIDs[variantID] = struct{}{}
		fileSize := probe.FileSizeBytes
		if fileSize <= 0 {
			fileSize = candidate.Size
		}
		if key := strings.TrimSpace(candidate.RenditionKey); key != "" {
			servedRenditions[key] = struct{}{}
		}
		variants = append(variants, adapter.MediaURLVariant{
			VariantID: variantID, RenditionID: stableXHSRenditionID(mediaID, renditionKey, candidate.Quality, candidate.Codec, width, height, candidate.Duration), URL: candidate.URL, Source: candidate.Source, Quality: candidate.Quality, FormatID: formatID,
			MimeType: contentType, Codec: candidate.Codec, Width: width, Height: height, DurationMS: candidate.Duration, IsPrimary: len(variants) == 0,
			FileSizeBytes: fileSize, FPS: candidate.FPS, Filename: filenameForXHSMIME(filename, contentType), Watermarked: candidate.Watermarked,
		})
	}
	return variants, dropped
}

func candidateDimensions(candidates []xhsCandidate, fallbackWidth, fallbackHeight int32) (int32, int32) {
	for _, candidate := range candidates {
		if candidate.Width > 0 && candidate.Height > 0 {
			return candidate.Width, candidate.Height
		}
	}
	return fallbackWidth, fallbackHeight
}

func (a *ContentAdapter) resolveYTDLPVideo(ctx context.Context, rawURL string) (adapter.ResolvedContent, error) {
	raw, err := a.client.ytdlpJSON(ctx, rawURL)
	if err != nil {
		return adapter.ResolvedContent{}, err
	}
	var payload ytdlpPayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return adapter.ResolvedContent{}, errors.New("xiaohongshu: invalid yt-dlp json")
	}
	contentID := safeXHSIdentifier(payload.ID)
	if contentID == "" {
		return adapter.ResolvedContent{}, errors.New("xiaohongshu: invalid fallback video")
	}
	formats := append([]ytdlpFormat(nil), payload.Formats...)
	if strings.TrimSpace(payload.URL) != "" {
		formats = append(formats, ytdlpFormat{
			FormatID: "url", URL: payload.URL, Ext: payload.Ext, Width: payload.Width, Height: payload.Height,
			FPS: payload.FPS, FileSize: payload.FileSize, FileSizeApprox: payload.FileSizeApprox,
			VCodec: payload.VCodec, MimeType: payload.MimeType,
		})
	}
	videoFormats := make([]ytdlpFormat, 0, len(formats))
	for _, format := range formats {
		if isYTDLPVideoFormat(format, payload.Duration) {
			videoFormats = append(videoFormats, format)
		}
	}
	if len(videoFormats) == 0 {
		return adapter.ResolvedContent{}, errors.New("xiaohongshu: fallback is not a video")
	}
	videoFormats = dedupeXHSFormats(videoFormats)
	sort.SliceStable(videoFormats, func(i, j int) bool { return formatScore(videoFormats[i]) > formatScore(videoFormats[j]) })
	candidates := make([]xhsCandidate, 0, len(videoFormats))
	for index, format := range videoFormats {
		formatID := strings.TrimSpace(format.FormatID)
		if formatID == "" {
			formatID = fmt.Sprintf("video-%s-%dx%d-%d", strings.ToLower(strings.TrimSpace(format.Ext)), format.Width, format.Height, index)
		}
		candidates = append(candidates, xhsCandidate{
			FormatID: formatID, Source: "yt_dlp", Quality: formatID, URL: format.URL,
			Codec: strings.TrimSpace(format.VCodec),
			Width: int32(format.Width), Height: int32(format.Height), Duration: secondsToMillis(payload.Duration),
			Size: firstPositive(format.FileSize, format.FileSizeApprox), FPS: format.FPS,
		})
	}
	mediaID := stableXHSMediaID(contentID, contentID, 0, adapter.MediaTypeVideo, adapter.MediaRolePrimary)
	width, height := candidateDimensions(candidates, int32(payload.Width), int32(payload.Height))
	variants, _ := a.probeCandidates(ctx, candidates, rawURL, mediaID, adapter.MediaTypeVideo, width, height, xhsVideoFilename(contentID))
	if len(variants) == 0 {
		return adapter.ResolvedContent{}, errors.New("xiaohongshu: no verified fallback video")
	}
	content := adapter.ResolvedContent{
		Platform: adapter.PlatformXiaohongshu, PlatformContentID: contentID, CanonicalURL: xhsCanonicalURL(contentID),
		ContentKind: adapter.ContentKindVideo, PrimaryMediaType: adapter.MediaTypeVideo,
		Title: strings.TrimSpace(payload.Title), Body: strings.TrimSpace(payload.Description), Topics: cleanStrings(payload.Tags),
		PublishedAt: payload.Timestamp, ParseStatus: adapter.ParseStatusReady,
		Media: []adapter.ContentMedia{{
			MediaID: mediaID, Position: 0, MediaType: adapter.MediaTypeVideo, Role: adapter.MediaRolePrimary,
			Width: variants[0].Width, Height: variants[0].Height, DurationMS: variants[0].DurationMS,
			MimeType: variants[0].MimeType, Format: xhsMediaFormat(variants[0].MimeType), Quality: variants[0].Quality, URLVariants: variants,
		}},
	}
	var coverCandidates []xhsCandidate
	if thumbnail := strings.TrimSpace(payload.Thumbnail); thumbnail != "" {
		coverCandidates = []xhsCandidate{{
			FormatID: "yt-dlp-thumbnail", Source: "yt_dlp_thumbnail", Quality: "PLATFORM_COVER", URL: thumbnail,
			Width: int32(payload.Width), Height: int32(payload.Height),
		}}
	}
	a.prependVideoCover(ctx, &content, coverCandidates, rawURL, "", int32(payload.Width), int32(payload.Height))
	if content.Title == "" {
		content.Warnings = appendXHSWarning(content.Warnings, WarningMissingTitle)
	}
	if content.Body == "" {
		content.Warnings = appendXHSWarning(content.Warnings, WarningMissingBody)
	}
	if strings.TrimSpace(payload.UploaderID) == "" && strings.TrimSpace(payload.Uploader) == "" {
		content.Warnings = appendXHSWarning(content.Warnings, WarningMissingAuthor)
	} else {
		content.Author = &adapter.ContentAuthor{
			PlatformAuthorID: strings.TrimSpace(payload.UploaderID), Nickname: strings.TrimSpace(payload.Uploader),
			ProfileURL: xhsProfileURL(payload.UploaderID),
		}
	}
	content.Warnings = appendXHSWarning(content.Warnings, WarningMissingMetrics)
	content.FusedText = xhsFusedText(content.Title, content.Body, content.Topics)
	return finalizeContent(content), nil
}

func stableXHSRenditionID(mediaID, renditionKey, quality, codec string, width, height int32, durationMS int64) string {
	identity := fmt.Sprintf("%s\x00%s\x00%s\x00%s\x00%d\x00%d\x00%d", strings.TrimSpace(mediaID), strings.TrimSpace(renditionKey), strings.TrimSpace(quality), strings.TrimSpace(codec), width, height, durationMS)
	return strings.TrimSpace(mediaID) + ":rendition:generated:" + xhsStableHash(identity)
}

func isYTDLPVideoFormat(format ytdlpFormat, durationSeconds float64) bool {
	vcodec := strings.ToLower(strings.TrimSpace(format.VCodec))
	if vcodec != "" && vcodec != "none" {
		return true
	}
	if strings.HasPrefix(normalizedContentType(format.MimeType), "video/") {
		return true
	}
	if vcodec == "none" || durationSeconds <= 0 {
		return false
	}
	switch strings.ToLower(strings.TrimSpace(format.Ext)) {
	case "mp4", "webm", "mov", "m4v", "mkv":
		return true
	default:
		return false
	}
}

func finalizeContent(content adapter.ResolvedContent) adapter.ResolvedContent {
	normalizedMetrics, metricsErr := adapter.NormalizeContentMetrics(content.Platform, content.Metrics)
	switch {
	case metricsErr != nil:
		content.Metrics = nil
		content.Warnings = appendXHSWarning(content.Warnings, adapter.WarningInvalidMetrics)
	case adapter.ContentMetricsMissingExpected(content.Platform, normalizedMetrics):
		content.Metrics = normalizedMetrics
		content.Warnings = appendXHSWarning(content.Warnings, WarningMissingMetrics)
	default:
		content.Metrics = normalizedMetrics
	}
	if content.ParseStatus != adapter.ParseStatusPartial {
		content.ParseStatus = adapter.ParseStatusReady
	}
	return content
}

func noteIDFromURL(rawURL string) string {
	parsed, err := url.Parse(strings.TrimSpace(rawURL))
	if err != nil {
		return ""
	}
	host := strings.TrimSuffix(strings.ToLower(parsed.Hostname()), ".")
	if host != "xiaohongshu.com" && !strings.HasSuffix(host, ".xiaohongshu.com") {
		return ""
	}
	parts := strings.Split(strings.Trim(parsed.Path, "/"), "/")
	for index, part := range parts {
		isExplore := part == "explore"
		isDiscoveryItem := part == "item" && index > 0 && parts[index-1] == "discovery"
		if (isExplore || isDiscoveryItem) && index+1 < len(parts) {
			return safeXHSIdentifier(parts[index+1])
		}
	}
	return ""
}

func xhsCanonicalURL(noteID string) string {
	return "https://www.xiaohongshu.com/explore/" + noteID
}

func xhsProfileURL(userID string) string {
	userID = safeXHSIdentifier(userID)
	if userID == "" {
		return ""
	}
	return "https://www.xiaohongshu.com/user/profile/" + userID
}

func safeXHSIdentifier(value string) string {
	value = strings.TrimSpace(value)
	if value == "" || len(value) > 128 {
		return ""
	}
	for _, char := range value {
		if (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z') || (char >= '0' && char <= '9') || char == '-' || char == '_' {
			continue
		}
		return ""
	}
	return value
}

func safeXHSPlatformID(value string) string {
	value = strings.TrimSpace(value)
	if value == "" || len(value) > 256 {
		return ""
	}
	lower := strings.ToLower(value)
	if strings.HasPrefix(lower, "http://") || strings.HasPrefix(lower, "https://") || strings.ContainsAny(value, "?#") {
		return ""
	}
	if safe := safeXHSIdentifier(value); safe != "" {
		return safe
	}
	return "encoded-" + xhsStableHash(value)
}

func safeXHSFormatID(value string) string {
	if safe := safeXHSPlatformID(value); safe != "" {
		return safe
	}
	return "generated"
}

func stableXHSMediaID(contentID, platformMediaID string, position int32, mediaType adapter.MediaType, role adapter.MediaRole) string {
	if platformMediaID = safeXHSPlatformID(platformMediaID); platformMediaID != "" {
		return "xiaohongshu:media:" + platformMediaID
	}
	identity := fmt.Sprintf("%s\x00%d\x00%d\x00%d", contentID, position, mediaType, role)
	return "xiaohongshu:media:generated:" + xhsStableHash(identity)
}

func stableXHSVariantID(mediaID, formatID, source, quality string, width, height int32, contentType string) string {
	if formatID != "" && formatID != "generated" {
		return mediaID + ":variant:format:" + formatID
	}
	identity := fmt.Sprintf("%s\x00%s\x00%s\x00%d\x00%d\x00%s", mediaID, source, quality, width, height, contentType)
	return mediaID + ":variant:generated:" + xhsStableHash(identity)
}

func stableXHSPairID(contentID, platformMediaID string, position int32) string {
	if platformMediaID = safeXHSPlatformID(platformMediaID); platformMediaID != "" {
		return "xiaohongshu:pair:" + platformMediaID
	}
	return "xiaohongshu:pair:generated:" + xhsStableHash(fmt.Sprintf("%s\x00%d", contentID, position))
}

func xhsStableHash(value string) string {
	sum := sha256.Sum256([]byte(value))
	return hex.EncodeToString(sum[:])
}

func normalizedContentType(value string) string {
	value = strings.TrimSpace(value)
	if value == "" {
		return ""
	}
	mediaType, _, err := mime.ParseMediaType(value)
	if err == nil {
		return strings.ToLower(strings.TrimSpace(mediaType))
	}
	if separator := strings.IndexByte(value, ';'); separator >= 0 {
		value = value[:separator]
	}
	return strings.ToLower(strings.TrimSpace(value))
}

func xhsMediaFormat(contentType string) string {
	switch normalizedContentType(contentType) {
	case "image/jpeg":
		return "jpeg"
	case "image/png":
		return "png"
	case "image/webp":
		return "webp"
	case "image/avif":
		return "avif"
	case "image/gif":
		return "gif"
	case "image/heic", "image/heif":
		return "heic"
	case "video/mp4":
		return "mp4"
	case "video/webm":
		return "webm"
	case "video/quicktime":
		return "mov"
	default:
		return ""
	}
}

func xhsImageFilename(contentID string, position int) string {
	return fmt.Sprintf("xiaohongshu_%s_%02d.jpg", contentID, position+1)
}

func xhsLiveFilename(contentID string, position int) string {
	return fmt.Sprintf("xiaohongshu_%s_live_%02d.mp4", contentID, position+1)
}

func xhsVideoFilename(contentID string) string {
	return "xiaohongshu_" + contentID + ".mp4"
}

func xhsCoverFilename(contentID string) string {
	return "xiaohongshu_" + contentID + "_cover.jpg"
}

func filenameForXHSMIME(filename, contentType string) string {
	extension := xhsMediaFormat(contentType)
	if extension == "" {
		return filename
	}
	if index := strings.LastIndexByte(filename, '.'); index >= 0 {
		filename = filename[:index]
	}
	return filename + "." + extension
}

func appendXHSWarning(warnings []string, value string) []string {
	for _, warning := range warnings {
		if warning == value {
			return warnings
		}
	}
	return append(warnings, value)
}

func xhsFusedText(title, body string, topics []string) string {
	parts := make([]string, 0, 2+len(topics))
	if title = strings.TrimSpace(title); title != "" {
		parts = append(parts, title)
	}
	if body = strings.TrimSpace(body); body != "" && body != title {
		parts = append(parts, body)
	}
	for _, topic := range topics {
		if topic = strings.TrimSpace(topic); topic != "" {
			parts = append(parts, topic)
		}
	}
	return strings.Join(parts, "\n")
}

func cleanStrings(values []string) []string {
	out := make([]string, 0, len(values))
	seen := make(map[string]struct{})
	for _, value := range values {
		value = strings.TrimSpace(value)
		if value == "" {
			continue
		}
		if _, ok := seen[value]; ok {
			continue
		}
		seen[value] = struct{}{}
		out = append(out, value)
	}
	return out
}

func firstRaw(values ...json.RawMessage) json.RawMessage {
	for _, value := range values {
		trimmed := strings.TrimSpace(string(value))
		if trimmed != "" && trimmed != "null" {
			return value
		}
	}
	return nil
}

func normalizeUnixTimestamp(value int64) int64 {
	if value > 10_000_000_000 {
		return value / 1000
	}
	return value
}
