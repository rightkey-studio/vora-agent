package douyin

import (
	"reflect"
	"testing"
)

func TestExtractInputsAndNormalize(t *testing.T) {
	raw := "复制口令 https://v.douyin.com/iRabc12/?from=copy ，备用视频 7333333333333333333"
	got := ExtractInputs([]string{raw, "https://v.douyin.com/iRabc12/?from=copy"})
	want := []string{
		"https://v.douyin.com/iRabc12/?from=copy",
		"7333333333333333333",
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("ExtractInputs() = %#v, want %#v", got, want)
	}

	if got := NormalizeInput("douyin.com/share/video/7333333333333333333?modal_id=7333333333333333333"); got != "https://www.douyin.com/share/video/7333333333333333333/" {
		t.Fatalf("NormalizeInput() = %q", got)
	}
}
