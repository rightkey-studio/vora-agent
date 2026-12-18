package detect

import (
	"encoding/json"
	"strings"
	"testing"

	"vora-agent/content-resolver/internal/adapter"
)

func TestExtractKeepsPrivateXHSFetchURLAndSanitizesPublicInputs(t *testing.T) {
	tests := []struct {
		name          string
		input         string
		wantFetchURL  string
		wantPublicURL string
	}{
		{
			name:          "direct note url",
			input:         `分享文案 https://www.xiaohongshu.com/discovery/item/6a32ba890000000011011785?source=webshare&amp;xsec_token=secret&amp;xsec_source=pc_share&amp;signature=signed`,
			wantFetchURL:  `https://www.xiaohongshu.com/discovery/item/6a32ba890000000011011785?source=webshare&xsec_token=secret&xsec_source=pc_share&signature=signed`,
			wantPublicURL: `https://www.xiaohongshu.com/discovery/item/6a32ba890000000011011785`,
		},
		{
			name:          "short link",
			input:         `分享文案 http://xhslink.com/o/7mQ5NUj537Y?source=share&xsec_token=secret&signature=signed 戳进【小红书】`,
			wantFetchURL:  `http://xhslink.com/o/7mQ5NUj537Y?source=share&xsec_token=secret&signature=signed`,
			wantPublicURL: `http://xhslink.com/o/7mQ5NUj537Y`,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := Extract(tt.input)
			if err != nil {
				t.Fatalf("Extract() error = %v", err)
			}
			if len(got) != 1 {
				t.Fatalf("Extract() count = %d, want 1: %#v", len(got), got)
			}
			if got[0].URL != tt.wantFetchURL {
				t.Fatalf("fetch url = %q, want %q", got[0].URL, tt.wantFetchURL)
			}
			if got[0].CanonicalURL != tt.wantPublicURL {
				t.Fatalf("canonical url = %q, want %q", got[0].CanonicalURL, tt.wantPublicURL)
			}
			if got[0].RawInput != tt.wantPublicURL {
				t.Fatalf("raw input = %q, want display value %q", got[0].RawInput, tt.wantPublicURL)
			}

			publicJSON, err := json.Marshal(struct {
				RawInput     string `json:"raw_input"`
				CanonicalURL string `json:"canonical_url"`
			}{RawInput: got[0].RawInput, CanonicalURL: got[0].CanonicalURL})
			if err != nil {
				t.Fatalf("json.Marshal() error = %v", err)
			}
			serialized := strings.ToLower(string(publicJSON))
			for _, sensitive := range []string{"xsec", "token", "signature", "source="} {
				if strings.Contains(serialized, sensitive) {
					t.Fatalf("public fields contain %q: %s", sensitive, publicJSON)
				}
			}
		})
	}
}

func TestExtractPreservesBilibiliInputSemantics(t *testing.T) {
	input := `【视频】 https://www.bilibili.com/video/BV1kPEs6HEbT/?share_source=copy_web&amp;vd_source=secret`
	wantURL := `https://www.bilibili.com/video/BV1kPEs6HEbT/?share_source=copy_web&vd_source=secret`

	got, err := Extract(input)
	if err != nil {
		t.Fatalf("Extract() error = %v", err)
	}
	if len(got) != 1 {
		t.Fatalf("Extract() count = %d, want 1: %#v", len(got), got)
	}
	if got[0].URL != wantURL || got[0].CanonicalURL != wantURL || got[0].RawInput != input {
		t.Fatalf("input semantics changed: %#v", got[0])
	}
}

func TestExtractDeduplicatesRotatingXHSCredentialsByPublicURL(t *testing.T) {
	const publicURL = "https://www.xiaohongshu.com/discovery/item/6a32ba890000000011011785"
	firstPrivate := publicURL + "?xsec_token=first-secret&signature=first-signature"
	secondPrivate := publicURL + "?xsec_token=second-secret&signature=second-signature"

	got, err := Extract(firstPrivate + " " + secondPrivate)
	if err != nil {
		t.Fatalf("Extract() error = %v", err)
	}
	if len(got) != 1 {
		t.Fatalf("Extract() count = %d, want 1: %#v", len(got), got)
	}
	if got[0].URL != firstPrivate {
		t.Fatalf("private fetch URL = %q, want first URL %q", got[0].URL, firstPrivate)
	}
	if got[0].RawInput != publicURL || got[0].CanonicalURL != publicURL {
		t.Fatalf("public fields = raw:%q canonical:%q, want %q", got[0].RawInput, got[0].CanonicalURL, publicURL)
	}
}

func TestExtractRecognizesSupportedShareLinks(t *testing.T) {
	tests := []struct {
		name     string
		input    string
		platform adapter.Platform
		wantURL  string
	}{
		{
			name:     "xiaohongshu desktop link with html entities",
			input:    `https://www.xiaohongshu.com/discovery/item/6a32ba890000000011011785?source=webshare&amp;xhsshare=pc_web&amp;xsec_token=secret&amp;xsec_source=pc_share`,
			platform: adapter.PlatformXiaohongshu,
			wantURL:  `https://www.xiaohongshu.com/discovery/item/6a32ba890000000011011785?source=webshare&xhsshare=pc_web&xsec_token=secret&xsec_source=pc_share`,
		},
		{
			name:     "xiaohongshu mobile share text",
			input:    `极氪001自驾孟克特古道 孟克特古道，绝美人间仙境，唯... http://xhslink.com/o/7mQ5NUj537Y 戳进【小红书】发现精彩内容！`,
			platform: adapter.PlatformXiaohongshu,
			wantURL:  `http://xhslink.com/o/7mQ5NUj537Y`,
		},
		{
			name:     "xiaohongshu cn mobile share text image note",
			input:    `拍摄招募』想拍水库水或水手服的在哪？ https://xhslink.cn/o/8bePh7O1uDd 复制文字，打开【小红书】，笔记立刻呈现~`,
			platform: adapter.PlatformXiaohongshu,
			wantURL:  `https://xhslink.cn/o/8bePh7O1uDd`,
		},
		{
			name:     "xiaohongshu cn mobile share text video note",
			input:    `酒精度6% 冰箱已经翻空啦 @南烛🍫 📷a7R3 / 唯卓仕35m... https://xhslink.cn/o/4URD03VMpsf 小伙伴复制一下，打开【小红书】就能看到内容。`,
			platform: adapter.PlatformXiaohongshu,
			wantURL:  `https://xhslink.cn/o/4URD03VMpsf`,
		},
		{
			name:     "bilibili desktop link with html entities",
			input:    `https://www.bilibili.com/video/BV1kPEs6HEbT/?share_source=copy_web&amp;vd_source=secret`,
			platform: adapter.PlatformBilibili,
			wantURL:  `https://www.bilibili.com/video/BV1kPEs6HEbT/?share_source=copy_web&vd_source=secret`,
		},
		{
			name:     "bilibili mobile share text",
			input:    `【【补档】复盘谢娜薛之谦，谁才是真正狼人-哔哩哔哩】 https://b23.tv/Id9CJaJ`,
			platform: adapter.PlatformBilibili,
			wantURL:  `https://b23.tv/Id9CJaJ`,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := Extract(tt.input)
			if err != nil {
				t.Fatalf("Extract() error = %v", err)
			}
			if len(got) != 1 {
				t.Fatalf("Extract() count = %d, want 1: %#v", len(got), got)
			}
			if got[0].Platform != tt.platform {
				t.Fatalf("platform = %q, want %q", got[0].Platform, tt.platform)
			}
			if got[0].URL != tt.wantURL {
				t.Fatalf("url = %q, want %q", got[0].URL, tt.wantURL)
			}
		})
	}
}

func TestExtractIgnoresRequestedPlatform(t *testing.T) {
	got, err := Extract(`极氪001自驾孟克特古道 http://xhslink.com/o/7mQ5NUj537Y 戳进【小红书】发现精彩内容！`)
	if err != nil {
		t.Fatalf("Extract() error = %v", err)
	}
	if len(got) != 1 {
		t.Fatalf("Extract() count = %d, want 1: %#v", len(got), got)
	}
	if got[0].Platform != adapter.PlatformXiaohongshu {
		t.Fatalf("platform = %q, want %q", got[0].Platform, adapter.PlatformXiaohongshu)
	}
}

func TestExtractDeduplicatesSupportedLinksInOrder(t *testing.T) {
	input := `https://b23.tv/Id9CJaJ https://b23.tv/Id9CJaJ https://www.xiaohongshu.com/discovery/item/6a32ba890000000011011785`

	got, err := Extract(input)
	if err != nil {
		t.Fatalf("Extract() error = %v", err)
	}
	if len(got) != 2 {
		t.Fatalf("Extract() count = %d, want 2: %#v", len(got), got)
	}
	if got[0].Platform != adapter.PlatformBilibili || got[1].Platform != adapter.PlatformXiaohongshu {
		t.Fatalf("platform order = %q, %q", got[0].Platform, got[1].Platform)
	}
}
