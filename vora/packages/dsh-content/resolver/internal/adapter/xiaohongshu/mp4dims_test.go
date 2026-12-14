package xiaohongshu

import (
	"context"
	"os"
	"testing"

	"vora-agent/content-resolver/internal/adapter"
)

func TestParseMP4Dimensions(t *testing.T) {
	for _, tc := range []struct {
		file string
		tail int // >0 时只给文件最后 tail 字节，模拟 moov 在文件末尾的读取
		w, h int32
	}{
		{"testdata/portrait_36x64.mp4", 0, 36, 64},
		{"testdata/rotated_64x36.mp4", 0, 36, 64}, // 存储 64×36，旋转 90° 显示为 36×64
		{"testdata/moov_at_end_48x80.mp4", 900, 48, 80},
	} {
		data, err := os.ReadFile(tc.file)
		if err != nil {
			t.Fatal(err)
		}
		if tc.tail > 0 {
			data = data[len(data)-tc.tail:]
		}
		w, h, ok := parseMP4Dimensions(data)
		if !ok || w != tc.w || h != tc.h {
			t.Fatalf("%s: got %dx%d ok=%v, want %dx%d", tc.file, w, h, ok, tc.w, tc.h)
		}
	}
	if _, _, ok := parseMP4Dimensions([]byte("no boxes here moov but garbage")); ok {
		t.Fatal("garbage parsed")
	}
}

func TestOriginalVideoUsesMeasuredSizeAndMirrorsCollapse(t *testing.T) {
	const contentID = "65a000000000000001000099"
	html := `<script>window.__INITIAL_STATE__={"note":{"noteDetailMap":{"` + contentID + `":{"note":{"noteId":"` + contentID + `","type":"video","title":"t","imageList":[],"video":{"consumer":{"originVideoKey":"pre_post/originalkey1234"},"media":{"stream":{"h264":[{"masterUrl":"https://media.example.test/h264-master.mp4","backupUrls":["https://media.example.test/h264-backup.mp4"],"width":720,"height":1282,"duration":92467,"fps":60,"qualityType":"HD"}],"h265":[{"masterUrl":"https://media.example.test/h265-master.mp4","backupUrls":["https://media.example.test/h265-backup.mp4"],"width":720,"height":1282,"qualityType":"HD"}]}}}}}}}};</script>`
	run := func(failing map[string]bool, measured bool) adapter.ResolvedContent {
		client := NewClient()
		client.fetchPage = func(context.Context, string) ([]byte, string, error) {
			return []byte(html), "https://www.xiaohongshu.com/explore/" + contentID, nil
		}
		client.probeMedia = func(_ context.Context, u, _ string) (mediaProbe, error) {
			if failing[u] {
				return mediaProbe{}, os.ErrNotExist
			}
			return mediaProbe{FileSizeBytes: 1024, ContentType: "video/mp4"}, nil
		}
		client.mp4Probe = func(context.Context, string) (int32, int32, error) {
			if !measured {
				return 0, 0, os.ErrNotExist
			}
			return 1078, 1920, nil
		}
		content, err := NewContentAdapter(client).Resolve(context.Background(), adapter.Input{URL: "https://www.xiaohongshu.com/explore/" + contentID})
		if err != nil {
			t.Fatal(err)
		}
		return content
	}
	video := func(c adapter.ResolvedContent) adapter.ContentMedia {
		for _, m := range c.Media {
			if m.MediaType == adapter.MediaTypeVideo {
				return m
			}
		}
		t.Fatal("no video")
		return adapter.ContentMedia{}
	}

	v := video(run(nil, true))
	if len(v.URLVariants) != 3 {
		t.Fatalf("want original + h264 + h265 (no mirrors), got %d: %+v", len(v.URLVariants), v.URLVariants)
	}
	if o := v.URLVariants[0]; o.Source != "note_original" || o.Width != 1078 || o.Height != 1920 || v.Width != 1078 || v.Height != 1920 {
		t.Fatalf("original should carry its measured size: %+v / media %dx%d", o, v.Width, v.Height)
	}
	for _, x := range v.URLVariants[1:] {
		if x.Width != 720 || x.Height != 1282 {
			t.Fatalf("stream size: %+v", x)
		}
	}

	// 主地址失败时才用备用地址。
	v = video(run(map[string]bool{"https://media.example.test/h264-master.mp4": true}, true))
	if len(v.URLVariants) != 3 || v.URLVariants[1].URL != "https://media.example.test/h264-backup.mp4" {
		t.Fatalf("backup should replace failed master: %+v", v.URLVariants)
	}

	// 读不到原始文件宽高时不显示借来的 720p。
	v = video(run(nil, false))
	if o := v.URLVariants[0]; o.Width != 0 || o.Height != 0 {
		t.Fatalf("unmeasured original must not borrow stream size: %+v", o)
	}
}
