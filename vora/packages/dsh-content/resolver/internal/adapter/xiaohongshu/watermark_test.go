package xiaohongshu

import (
	"testing"
)

func TestXHSFormatHasWatermark(t *testing.T) {
	cases := []struct {
		name string
		fmt  ytdlpFormat
		want bool
	}{
		{
			name: "direct origin",
			fmt:  ytdlpFormat{FormatID: "direct", URL: "https://sns-video-bd.xhscdn.com/abc/origin.mp4"},
			want: false,
		},
		{
			name: "stream transcode",
			fmt:  ytdlpFormat{FormatID: "0", URL: "https://sns-video-v6.xhscdn.com/stream/1/110/258/foo_258.mp4"},
			want: true,
		},
		{
			name: "backup stream",
			fmt:  ytdlpFormat{FormatID: "1", URL: "https://sns-bak-v1.xhscdn.com/stream/1/110/258/foo_258.mp4"},
			want: true,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := xhsFormatHasWatermark(tc.fmt); got != tc.want {
				t.Fatalf("xhsFormatHasWatermark() = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestDedupeXHSFormatsMergesCDNMirror(t *testing.T) {
	streamPath := "/stream/1/110/258/01ea4a4d5809d4e7010370019f323e6eb0_258.mp4"
	formats := dedupeXHSFormats([]ytdlpFormat{
		{FormatID: "0", URL: "https://sns-video-v6.xhscdn.com" + streamPath + "?sign=abc", Width: 720, Height: 1280, FileSize: 2498158},
		{FormatID: "1", URL: "https://sns-bak-v1.xhscdn.com" + streamPath, Width: 720, Height: 1280, FileSize: 2498158},
		{FormatID: "direct", URL: "https://sns-video-bd.xhscdn.com/origin-key", Width: 1080, Height: 1920, FileSize: 5000000},
	})
	if len(formats) != 2 {
		t.Fatalf("deduped formats = %d, want 2", len(formats))
	}
	ids := map[string]bool{}
	for _, format := range formats {
		ids[format.FormatID] = true
	}
	if !ids["0"] || !ids["direct"] {
		t.Fatalf("format ids = %#v, want stream primary + direct", ids)
	}
	if ids["1"] {
		t.Fatal("backup mirror should be removed")
	}
}
