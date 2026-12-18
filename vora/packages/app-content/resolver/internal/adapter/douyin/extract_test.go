package douyin

import (
	"fmt"
	"strings"
	"testing"
)

const routerHTML = `<html><script>window._ROUTER_DATA = {"loaderData":{"video_(id)/page":{"videoInfoRes":{"item_list":[{"aweme_id":"7267435948139367692","desc":"测试视频","create_time":1692144000,"author":{"nickname":"作者"},"video":{"duration":8521,"width":1280,"height":720,"cover":{"url_list":["https://p3-pc.douyinpic.com/img/tos-cn-i-0813/example~tplv-dy-resize-origshort-autoq-75.jpeg"]},"origin_cover":{"url_list":["https://p9-sign.douyinpic.com/tos-cn-p-0015/origin-cover.jpeg?x-expires=1710000000"]},"play_addr":{"url_list":["https://example.com/aweme/v1/playwm/?video_id=v0200fg10000","https://example.com/aweme/v1/play/?video_id=v0200fg10000"]}}}]}}}}</script></html>`

func TestExtractItemReadsRouterData(t *testing.T) {
	item, err := ExtractItem(routerHTML)
	if err != nil {
		t.Fatalf("ExtractItem() error = %v", err)
	}
	if item.ID != "7267435948139367692" || item.Title != "测试视频" || item.Author != "作者" {
		t.Fatalf("unexpected item: %#v", item)
	}
	if item.DurationMS != 8521 || item.Width != 1280 || item.Height != 720 {
		t.Fatalf("unexpected video fields: %#v", item)
	}
	if item.CoverURL != "https://p9-sign.douyinpic.com/tos-cn-p-0015/origin-cover.jpeg?x-expires=1710000000" {
		t.Fatalf("CoverURL = %q, want origin cover", item.CoverURL)
	}
}

func TestPlayURLsPreferNonWatermarkedCandidate(t *testing.T) {
	item, err := ExtractItem(routerHTML)
	if err != nil {
		t.Fatalf("ExtractItem() error = %v", err)
	}
	urls := PlayURLs(item)
	if len(urls) < 2 {
		t.Fatalf("PlayURLs() len = %d, want >= 2", len(urls))
	}
	if urls[0].URL != "https://example.com/aweme/v1/play/?video_id=v0200fg10000" || urls[0].IsWatermarked {
		t.Fatalf("first candidate = %#v, want no-watermark play url", urls[0])
	}
}

func TestPlayURLsKeepsDerivedAndWatermarkedIDsDistinct(t *testing.T) {
	item := itemFromRaw(rawItem{
		ID: "7000000000000000077",
		Video: rawVideo{PlayAddr: rawPlayAddr{URLList: []string{
			"https://media.example.test/playwm/video.mp4",
		}}},
	}, nil)
	urls := PlayURLs(item)
	if len(urls) != 2 || urls[0].IsWatermarked || !urls[1].IsWatermarked {
		t.Fatalf("play candidates = %#v", urls)
	}
	if urls[0].FormatID == urls[1].FormatID {
		t.Fatalf("derived and watermarked candidate share format id %q", urls[0].FormatID)
	}
}

func TestPlayURLsDoesNotReclassifyExplicitWatermarkedQuery(t *testing.T) {
	item := itemFromRaw(rawItem{
		ID: "7000000000000000078",
		Video: rawVideo{PlayAddr: rawPlayAddr{URLList: []string{
			"https://media.example.test/aweme/v1/play/?video_id=fixture&watermark=1",
		}}},
	}, nil)
	urls := PlayURLs(item)
	if len(urls) != 1 || !urls[0].IsWatermarked || urls[0].Watermarked == nil || !*urls[0].Watermarked {
		t.Fatalf("play candidates = %#v, want one explicitly watermarked candidate", urls)
	}
}

func TestExtractAppDetailItemAddsNonWatermarkedCandidates(t *testing.T) {
	body := `{
		"status_code": 0,
		"aweme_detail": {
			"aweme_id": "7614829231155006726",
			"desc": "app detail",
			"author": {"nickname": "app author"},
			"video": {
				"duration": 1234,
				"fps": 29.97,
				"cover": {"url_list": ["https://p3-pc.douyinpic.com/img/tos-cn-i-0813/app-cover.jpeg"]},
				"play_addr_h264": {"url_list": ["https://v6-chd.douyinvod.com/video/tos/h264/?mime_type=video_mp4"]},
				"play_addr": {"url_list": ["https://api-play.amemv.com/aweme/v1/play/?video_id=v03033g10000"]},
				"download_addr": {"url_list": ["https://api-play.amemv.com/aweme/v1/play/?video_id=v03033g10000&watermark=0"]}
			}
		}
	}`
	item, err := ExtractAppDetailItem(body)
	if err != nil {
		t.Fatalf("ExtractAppDetailItem() error = %v", err)
	}
	urls := PlayURLs(item)
	if len(urls) == 0 {
		t.Fatal("PlayURLs() returned no candidates")
	}
	if urls[0].URL != "https://v6-chd.douyinvod.com/video/tos/h264/?mime_type=video_mp4" {
		t.Fatalf("first candidate = %q, want h264 app detail URL", urls[0].URL)
	}
	if item.CoverURL != "https://p3-pc.douyinpic.com/img/tos-cn-i-0813/app-cover.jpeg" {
		t.Fatalf("CoverURL = %q, want app detail cover", item.CoverURL)
	}
	if item.FPS != 29.97 {
		t.Fatalf("FPS = %v, want 29.97", item.FPS)
	}
	if urls[0].Watermarked != nil {
		t.Fatalf("app play watermark = %v, want unknown without explicit evidence", *urls[0].Watermarked)
	}
}

func TestExtractImageListFallbackShapesAndEvidence(t *testing.T) {
	tests := []struct {
		name      string
		fieldJSON string
		wantLive  bool
	}{
		{
			name: "image post image list",
			fieldJSON: `"image_post_info":{"image_list":[{
				"uri":"post-list-1","width":1080,"height":1440,"is_live_photo":1,
				"watermark_free_download_url_list":["https://media.example.test/free.jpg"],
				"origin_image":{"url_list":["https://media.example.test/origin.jpg"]},
				"download_url":{"url_list":["https://media.example.test/download.jpg"]},
				"owner_watermark_image":{"url_list":["https://media.example.test/owner.jpg"]},
				"video_play_addr":{"url_list":["https://media.example.test/live-play.mp4"]},
				"video_download_addr":{"url_list":["https://media.example.test/live-download.mp4"]}
			}]}`,
			wantLive: true,
		},
		{
			name:      "top image list",
			fieldJSON: `"image_list":[{"uri":"top-list-1","url_list":["https://media.example.test/top.jpg"]}]`,
		},
	}
	for index, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			contentID := fmt.Sprintf("70000000000000001%02d", index)
			html := `<script>window._ROUTER_DATA = {"loaderData":{"note":{"videoInfoRes":{"item_list":[{"aweme_id":"` + contentID + `",` + tc.fieldJSON + `}]}}}}</script>`
			item, err := ExtractItemForID(html, contentID)
			if err != nil {
				t.Fatalf("extract: %v", err)
			}
			if len(item.Images) != 1 || item.Images[0].IsLivePhoto != tc.wantLive {
				t.Fatalf("images = %#v", item.Images)
			}
			if tc.wantLive {
				image := item.Images[0]
				if len(image.URLVariants) != 4 || len(image.MotionCandidates) != 2 {
					t.Fatalf("image variants/motion = %d/%d", len(image.URLVariants), len(image.MotionCandidates))
				}
				if image.URLVariants[0].Watermarked == nil || *image.URLVariants[0].Watermarked || image.URLVariants[3].Watermarked == nil || !*image.URLVariants[3].Watermarked {
					t.Fatalf("watermark evidence = %#v", image.URLVariants)
				}
			}
		})
	}
}

func TestExtractAppDetailItemRedactsProviderStatusMessage(t *testing.T) {
	const secret = "Authorization=provider-secret"
	_, err := ExtractAppDetailItem(`{"status_code": 1, "status_msg": "` + secret + `"}`)
	if err == nil {
		t.Fatal("provider failure unexpectedly accepted")
	}
	if strings.Contains(err.Error(), secret) {
		t.Fatalf("provider status leaked in error: %q", err)
	}
}

func TestBitRateCandidatesUseStableDistinctFormats(t *testing.T) {
	video := rawVideo{BitRate: []rawBitRate{
		{GearName: "720p", BitRate: 1_500_000, FPS: 30, PlayAddr: rawPlayAddr{URLList: []string{"https://media.example.test/720.mp4"}, Width: 1280, Height: 720, DataSize: 12_000}},
		{GearName: "1080p", BitRate: 3_000_000, IsH265: 1, FPS: 60, PlayAddr: rawPlayAddr{URLList: []string{"https://media.example.test/1080.mp4"}, Width: 1920, Height: 1080, DataSize: 24_000}},
	}}
	for name, candidates := range map[string][]PlayURL{
		"web": webVideoCandidates(video),
		"app": appPlayCandidates(video),
	} {
		if len(candidates) != 2 {
			t.Fatalf("%s candidates = %#v", name, candidates)
		}
		if candidates[0].FormatID == candidates[1].FormatID {
			t.Fatalf("%s bitrate formats collide: %q", name, candidates[0].FormatID)
		}
		if candidates[1].Codec != "h265" || candidates[1].Width != 1920 || candidates[1].Height != 1080 || candidates[1].FPS != 60 || candidates[1].BitrateBPS != 3_000_000 || candidates[1].FileSizeBytes != 24_000 {
			t.Fatalf("%s 1080p metadata = %#v", name, candidates[1])
		}
	}
}
