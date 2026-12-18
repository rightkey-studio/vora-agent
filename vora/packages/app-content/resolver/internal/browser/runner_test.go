package browser

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/chromedp/chromedp"
)

func TestHostResolverRulesOnlyKeepsAllowedSuffixes(t *testing.T) {
	got := hostResolverRules([]string{"douyin.com", " .DouyinVOD.com. ", "bad,rule", "*.wild", ""})
	want := "MAP * ~NOTFOUND, EXCLUDE douyin.com, EXCLUDE *.douyin.com, EXCLUDE douyinvod.com, EXCLUDE *.douyinvod.com"
	if got != want {
		t.Fatalf("hostResolverRules() = %q, want %q", got, want)
	}
	if hostResolverRules(nil) != "" {
		t.Fatal("empty allowlist should not emit rules")
	}
}

func TestNewRunnerRejectsMissingBinaryAndInvalidBudget(t *testing.T) {
	if _, err := NewRunner(Config{ExecPath: "/nonexistent/chromium", MaxConcurrent: 1, Timeout: time.Second}); err == nil {
		t.Fatal("NewRunner() accepted a missing executable")
	}
	if _, err := NewRunner(Config{ExecPath: os.Args[0], MaxConcurrent: 0, Timeout: time.Second}); err == nil {
		t.Fatal("NewRunner() accepted zero concurrency")
	}
}

func TestRunOutcomeClassification(t *testing.T) {
	cases := map[error]string{
		nil:                      "success",
		ErrTimeout:               "timeout",
		context.Canceled:         "canceled",
		ErrUnavailable:           "unavailable",
		errors.New("other"):      "failed",
		context.DeadlineExceeded: "timeout",
	}
	for err, want := range cases {
		if got := runOutcome(err); got != want {
			t.Fatalf("runOutcome(%v) = %q, want %q", err, got, want)
		}
	}
	if got := runOutcome(errors.Join(ErrPageRejected, errors.New("x"))); got != "rejected" {
		t.Fatalf("rejected outcome = %q", got)
	}
}

// 以下用例启动真实 headless 浏览器，需设置 CONTENT_RESOLVER_BROWSER_PATH。

func realRunner(t *testing.T, maxConcurrent int, timeout time.Duration, allowPrivate bool) (*Runner, string) {
	t.Helper()
	execPath := os.Getenv("CONTENT_RESOLVER_BROWSER_PATH")
	if execPath == "" {
		t.Skip("CONTENT_RESOLVER_BROWSER_PATH not set")
	}
	tempDir := t.TempDir()
	runner, err := NewRunner(Config{ExecPath: execPath, MaxConcurrent: maxConcurrent, Timeout: timeout, TempDir: tempDir, AllowPrivateNetworks: allowPrivate})
	if err != nil {
		t.Fatalf("NewRunner() error = %v", err)
	}
	return runner, tempDir
}

func assertResourcesReleased(t *testing.T, tempDir string) {
	t.Helper()
	entries, err := os.ReadDir(tempDir)
	if err != nil {
		t.Fatalf("read temp dir: %v", err)
	}
	if len(entries) != 0 {
		t.Fatalf("browser profile not removed: %d entries left", len(entries))
	}
	out, _ := exec.Command("pgrep", "-f", tempDir).Output()
	if strings.TrimSpace(string(out)) != "" {
		t.Fatalf("browser process still running: %s", out)
	}
}

func TestRunReleasesProcessAndProfileOnSuccessAndTimeout(t *testing.T) {
	runner, tempDir := realRunner(t, 1, 3*time.Second, false)
	var title string
	err := runner.Run(context.Background(), RunOptions{Name: "test"}, func(ctx context.Context) error {
		return chromedp.Run(ctx, chromedp.Navigate("data:text/html,<title>ok</title>"), chromedp.Title(&title))
	})
	if err != nil || title != "ok" {
		t.Fatalf("Run() title = %q err = %v", title, err)
	}
	assertResourcesReleased(t, tempDir)

	err = runner.Run(context.Background(), RunOptions{Name: "test"}, func(ctx context.Context) error {
		<-ctx.Done()
		return ctx.Err()
	})
	if !errors.Is(err, ErrTimeout) {
		t.Fatalf("Run() error = %v, want ErrTimeout", err)
	}
	assertResourcesReleased(t, tempDir)
}

func TestRunCancelReturnsCallerError(t *testing.T) {
	runner, tempDir := realRunner(t, 1, 20*time.Second, false)
	ctx, cancel := context.WithCancel(context.Background())
	err := runner.Run(ctx, RunOptions{Name: "test"}, func(ctx context.Context) error {
		cancel()
		<-ctx.Done()
		return ctx.Err()
	})
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("Run() error = %v, want context.Canceled", err)
	}
	assertResourcesReleased(t, tempDir)
}

func TestRunLimitsConcurrencyAndQueueWaitCountsTowardTimeout(t *testing.T) {
	runner, tempDir := realRunner(t, 1, 2*time.Second, false)
	started := make(chan struct{})
	release := make(chan struct{})
	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		_ = runner.Run(context.Background(), RunOptions{Name: "holder"}, func(ctx context.Context) error {
			close(started)
			select {
			case <-release:
			case <-ctx.Done():
			}
			return nil
		})
	}()
	<-started
	queuedCalled := false
	err := runner.Run(context.Background(), RunOptions{Name: "queued"}, func(context.Context) error {
		queuedCalled = true
		return nil
	})
	close(release)
	wg.Wait()
	if !errors.Is(err, ErrTimeout) || queuedCalled {
		t.Fatalf("queued Run() error = %v called = %t, want timeout without starting", err, queuedCalled)
	}
	assertResourcesReleased(t, tempDir)
}

func TestRunBlocksHostsOutsideAllowlistAndPrivateAddresses(t *testing.T) {
	hits := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		hits++
		_, _ = w.Write([]byte("<title>private</title>"))
	}))
	defer server.Close()
	runner, _ := realRunner(t, 1, 10*time.Second, false)

	for _, target := range []string{server.URL, strings.Replace(server.URL, "127.0.0.1", "localhost", 1), "https://example.com/"} {
		err := runner.Run(context.Background(), RunOptions{Name: "test", AllowedDomains: []string{"douyin.com"}}, func(ctx context.Context) error {
			return chromedp.Run(ctx, chromedp.Navigate(target))
		})
		if err == nil {
			t.Fatalf("navigation to %s should be blocked", target)
		}
	}
	if hits != 0 {
		t.Fatalf("private test server received %d requests", hits)
	}
}
