package douyin

import (
	"context"
	"os"
	"testing"
	"time"

	"vora-agent/content-resolver/internal/browser"
)

// TestLiveRestrictedSampleResolvesThroughBrowser 访问真实抖音样本，仅在显式设置
// CONTENT_RESOLVER_DOUYIN_LIVE=1 与 CONTENT_RESOLVER_BROWSER_PATH 时运行。
func TestLiveRestrictedSampleResolvesThroughBrowser(t *testing.T) {
	execPath := os.Getenv("CONTENT_RESOLVER_BROWSER_PATH")
	if os.Getenv("CONTENT_RESOLVER_DOUYIN_LIVE") != "1" || execPath == "" {
		t.Skip("live Douyin sample disabled")
	}
	runner, err := browser.NewRunner(browser.Config{ExecPath: execPath, MaxConcurrent: 1, Timeout: 30 * time.Second})
	if err != nil {
		t.Fatalf("NewRunner() error = %v", err)
	}
	client := NewClient()
	client.WebDetail = NewBrowserWebDetailFetcher(runner)
	content, err := client.ResolveContent(context.Background(), "https://v.douyin.com/XE3jN9ey2yo/")
	if err != nil {
		t.Fatalf("ResolveContent() error = %v", err)
	}
	if content.PlatformContentID != browserFixtureID || len(content.Media) == 0 {
		t.Fatalf("content id = %q media = %d", content.PlatformContentID, len(content.Media))
	}
	var primary = content.Media[len(content.Media)-1]
	t.Logf("title=%q duration_ms=%d size=%dx%d variants=%d", content.Title, primary.DurationMS, primary.Width, primary.Height, len(primary.URLVariants))
	if primary.DurationMS < 48000 || primary.DurationMS > 48300 || primary.Width != 1440 || primary.Height != 1920 {
		t.Fatalf("primary media = %dms %dx%d", primary.DurationMS, primary.Width, primary.Height)
	}
}
