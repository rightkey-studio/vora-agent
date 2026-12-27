package main

import (
	"context"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/chromedp/cdproto/network"
	"github.com/chromedp/chromedp"

	"vora-agent/content-resolver/internal/adapter/tiktok"
)

// TikTok only serves age-restricted works to a signed-in adult account. Signing in happens in a visible Chrome or
// Edge window with a profile of its own under the data directory, never the person's own browser profile; once the
// session cookie appears it is saved beside the records and the window closes. Records that waited for the sign-in
// are read again.
const (
	tiktokCookieFile    = "tiktok_cookie.txt"
	tiktokProfileDir    = "tiktok-login-profile"
	tiktokLoginURL      = "https://www.tiktok.com/login"
	tiktokLoginWait     = 5 * time.Minute
	tiktokSessionCookie = "sessionid"
)

type loginState struct {
	mu      sync.Mutex
	running bool
	problem *Problem
}

// openLoginWindow is replaced in tests.
var openLoginWindow = runLoginWindow

func (s *service) tiktokCookie() string {
	b, err := os.ReadFile(filepath.Join(s.store.dir, tiktokCookieFile))
	if err != nil {
		return ""
	}
	return string(b)
}

func (s *service) loginStatus(w http.ResponseWriter, _ *http.Request) {
	s.login.mu.Lock()
	running, problem := s.login.running, s.login.problem
	s.login.mu.Unlock()
	writeJSON(w, http.StatusOK, map[string]any{"signedIn": tiktok.NormalizeLoginCookie(s.tiktokCookie()) != "", "running": running, "problem": problem, "browser": s.browserPath != ""})
}

func (s *service) startLogin(w http.ResponseWriter, _ *http.Request) {
	if s.browserPath == "" {
		writeProblem(w, http.StatusConflict, &Problem{Code: "needs-browser", Message: "登录 TikTok 需要先装 Google Chrome 或 Microsoft Edge"})
		return
	}
	s.login.mu.Lock()
	if s.login.running {
		s.login.mu.Unlock()
		writeJSON(w, http.StatusOK, map[string]any{"running": true})
		return
	}
	s.login.running, s.login.problem = true, nil
	s.login.mu.Unlock()
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		ctx, cancel := context.WithTimeout(s.ctx, tiktokLoginWait)
		defer cancel()
		cookie, err := openLoginWindow(ctx, s.browserPath, filepath.Join(s.store.dir, tiktokProfileDir))
		if err == nil {
			err = os.WriteFile(filepath.Join(s.store.dir, tiktokCookieFile), []byte(cookie+"\n"), 0o600)
		}
		var problem *Problem
		switch {
		case err == nil:
		case errors.Is(err, context.DeadlineExceeded):
			problem = &Problem{Code: "login-timeout", Message: "5 分钟内没有完成登录，窗口已关闭。需要时再登录一次。"}
		case errors.Is(err, errLoginWindowClosed):
			problem = &Problem{Code: "login-closed", Message: "登录窗口关掉了，还没有登录。"}
		default:
			problem = &Problem{Code: "login-failed", Message: "没能打开 TikTok 登录窗口，确认 Chrome 或 Edge 能正常打开后再试。"}
		}
		s.login.mu.Lock()
		s.login.running, s.login.problem = false, problem
		s.login.mu.Unlock()
		if problem == nil {
			s.rereadWaitingForLogin()
		}
	}()
	writeJSON(w, http.StatusOK, map[string]any{"running": true})
}

func (s *service) rereadWaitingForLogin() {
	s.mu.Lock()
	ids := []string{}
	for id, rec := range s.records {
		if rec.Problem != nil && rec.Problem.Code == "tiktok-login" {
			ids = append(ids, id)
		}
	}
	s.mu.Unlock()
	for _, id := range ids {
		_, _ = s.restart(id, again{})
	}
}

func (s *service) clearLogin(w http.ResponseWriter, _ *http.Request) {
	s.login.mu.Lock()
	running := s.login.running
	s.login.mu.Unlock()
	if running {
		writeProblem(w, http.StatusConflict, &Problem{Code: "login-running", Message: "先在登录窗口里完成或关掉登录。"})
		return
	}
	_ = os.Remove(filepath.Join(s.store.dir, tiktokCookieFile))
	if err := os.RemoveAll(filepath.Join(s.store.dir, tiktokProfileDir)); err != nil {
		writeProblem(w, http.StatusInternalServerError, &Problem{Code: "storage", Message: "没能清除 TikTok 登录，检查磁盘后重试。"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

var errLoginWindowClosed = errors.New("login window closed")

func runLoginWindow(ctx context.Context, browserPath, profileDir string) (string, error) {
	if err := os.MkdirAll(profileDir, 0o700); err != nil {
		return "", err
	}
	opts := append([]chromedp.ExecAllocatorOption(nil), chromedp.DefaultExecAllocatorOptions[:]...)
	opts = append(opts,
		chromedp.ExecPath(browserPath),
		chromedp.UserDataDir(profileDir),
		chromedp.Flag("headless", false),
		chromedp.Flag("hide-scrollbars", false),
		chromedp.Flag("mute-audio", false),
		// Some sign-in methods refuse a browser that announces automation.
		chromedp.Flag("enable-automation", false),
		chromedp.Flag("disable-blink-features", "AutomationControlled"),
		chromedp.WindowSize(520, 860),
	)
	allocCtx, cancelAlloc := chromedp.NewExecAllocator(ctx, opts...)
	defer cancelAlloc()
	browserCtx, cancelBrowser := chromedp.NewContext(allocCtx)
	defer cancelBrowser()
	if err := chromedp.Run(browserCtx, network.Enable()); err != nil {
		return "", err
	}
	// A profile that signed in before usually still holds the session.
	if cookie, ok := readLogin(browserCtx); ok {
		return cookie, nil
	}
	if err := chromedp.Run(browserCtx, chromedp.Navigate(tiktokLoginURL)); err != nil {
		return "", windowError(ctx)
	}
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return "", ctx.Err()
		case <-browserCtx.Done():
			return "", windowError(ctx)
		case <-ticker.C:
		}
		if cookie, ok := readLogin(browserCtx); ok {
			return cookie, nil
		}
		if browserCtx.Err() != nil {
			return "", windowError(ctx)
		}
	}
}

func windowError(parent context.Context) error {
	if parent.Err() != nil {
		return parent.Err()
	}
	return errLoginWindowClosed
}

func readLogin(ctx context.Context) (string, bool) {
	var cookies []*network.Cookie
	err := chromedp.Run(ctx, chromedp.ActionFunc(func(ctx context.Context) error {
		var err error
		cookies, err = network.GetCookies().WithURLs([]string{"https://www.tiktok.com/"}).Do(ctx)
		return err
	}))
	if err != nil {
		return "", false
	}
	return cookieHeader(cookies)
}

// cookieHeader returns tiktok.com's cookies as one header once a non-empty session cookie is among them.
func cookieHeader(cookies []*network.Cookie) (string, bool) {
	signedIn := false
	parts := make([]string, 0, len(cookies))
	for _, c := range cookies {
		domain := strings.TrimPrefix(strings.ToLower(c.Domain), ".")
		if domain != "tiktok.com" && !strings.HasSuffix(domain, ".tiktok.com") {
			continue
		}
		if c.Name == tiktokSessionCookie && c.Value != "" {
			signedIn = true
		}
		parts = append(parts, c.Name+"="+c.Value)
	}
	sort.Strings(parts)
	return strings.Join(parts, "; "), signedIn
}
