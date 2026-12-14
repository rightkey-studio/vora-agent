// Package browser 提供 content-resolver 私有的受限无头浏览器运行器。
//
// 每次 Run 都启动一个独立浏览器进程和临时 profile，结束后终止进程并删除 profile，
// 不复用 cookie、缓存或个人浏览器数据。
package browser

import (
	"context"
	"errors"
	"fmt"
	"log"
	"os"
	"os/exec"
	"strings"
	"time"

	"github.com/chromedp/cdproto/network"
	"github.com/chromedp/chromedp"
)

var (
	// ErrUnavailable 表示浏览器进程无法启动或 DevTools 会话不可用。
	ErrUnavailable = errors.New("browser: unavailable")
	// ErrTimeout 表示排队或页面执行超过单次运行时限。
	ErrTimeout = errors.New("browser: timeout")
	// ErrPageRejected 表示页面明确未提供目标内容；调用方可用它区分超时与平台拒绝。
	ErrPageRejected = errors.New("browser: page rejected")
)

// privateURLPatterns 阻断页面直接访问 IP 字面量形式的本机与私网地址。
var privateURLPatterns = func() []string {
	patterns := []string{"*://localhost*", "*://127.*", "*://0.*", "*://10.*", "*://169.254.*", "*://192.168.*", "*://[*"}
	for octet := 16; octet <= 31; octet++ {
		patterns = append(patterns, fmt.Sprintf("*://172.%d.*", octet))
	}
	return patterns
}()

// Config 是浏览器运行器的资源边界。
type Config struct {
	ExecPath      string
	MaxConcurrent int
	Timeout       time.Duration
	TempDir       string
	// AllowPrivateNetworks 仅供本地测试页面使用，生产配置不暴露该开关。
	AllowPrivateNetworks bool
}

// RunOptions 描述一次页面任务的低基数名称与网络边界。
type RunOptions struct {
	// Name 用于日志，必须是固定的低基数字符串。
	Name      string
	UserAgent string
	// AllowedDomains 是可被浏览器 DNS 解析的域名后缀，其余域名一律解析失败。
	AllowedDomains []string
}

// Runner 用并发上限和超时约束临时浏览器进程。
type Runner struct {
	execPath             string
	timeout              time.Duration
	tempDir              string
	allowPrivateNetworks bool
	slots                chan struct{}
}

// NewRunner 校验浏览器可执行文件并构造运行器。
func NewRunner(cfg Config) (*Runner, error) {
	execPath, err := exec.LookPath(strings.TrimSpace(cfg.ExecPath))
	if err != nil {
		return nil, fmt.Errorf("browser: executable not found: %w", err)
	}
	if cfg.MaxConcurrent <= 0 || cfg.Timeout <= 0 {
		return nil, errors.New("browser: max concurrent and timeout must be positive")
	}
	return &Runner{
		execPath:             execPath,
		timeout:              cfg.Timeout,
		tempDir:              strings.TrimSpace(cfg.TempDir),
		allowPrivateNetworks: cfg.AllowPrivateNetworks,
		slots:                make(chan struct{}, cfg.MaxConcurrent),
	}, nil
}

// Run 在独立浏览器进程中执行 fn；排队时间计入单次时限，返回前保证进程退出并删除临时 profile。
func (r *Runner) Run(ctx context.Context, opts RunOptions, fn func(context.Context) error) (err error) {
	if r == nil || fn == nil {
		return ErrUnavailable
	}
	if ctx == nil {
		ctx = context.Background()
	}
	name := strings.TrimSpace(opts.Name)
	if name == "" {
		name = "unnamed"
	}
	started := time.Now()
	queueWait := time.Duration(0)
	defer func() {
		if err != nil {
			log.Printf("content browser run %s: %s after %s (queued %s)", name, runOutcome(err), time.Since(started).Round(time.Millisecond), queueWait.Round(time.Millisecond))
		}
	}()

	runCtx, cancelRun := context.WithTimeout(ctx, r.timeout)
	defer cancelRun()
	select {
	case r.slots <- struct{}{}:
	case <-runCtx.Done():
		return contextError(ctx, runCtx)
	}
	defer func() { <-r.slots }()
	queueWait = time.Since(started)

	profileDir, err := os.MkdirTemp(r.tempDir, "content-resolver-browser-")
	if err != nil {
		return ErrUnavailable
	}
	defer func() { _ = os.RemoveAll(profileDir) }()

	// 取消顺序为 tab → 进程（等待退出）→ 删除 profile → 释放并发槽。
	allocCtx, cancelAlloc := chromedp.NewExecAllocator(runCtx, r.allocatorOptions(profileDir, opts)...)
	defer cancelAlloc()
	browserCtx, cancelBrowser := chromedp.NewContext(allocCtx)
	defer cancelBrowser()

	setup := []chromedp.Action{network.Enable()}
	if !r.allowPrivateNetworks {
		setup = append(setup, network.SetBlockedURLs(privateURLPatterns))
	}
	if err := chromedp.Run(browserCtx, setup...); err != nil {
		if runCtx.Err() != nil {
			return contextError(ctx, runCtx)
		}
		return ErrUnavailable
	}
	if err := fn(browserCtx); err != nil {
		if runCtx.Err() != nil && !errors.Is(err, ErrPageRejected) {
			return contextError(ctx, runCtx)
		}
		return err
	}
	return nil
}

func (r *Runner) allocatorOptions(profileDir string, opts RunOptions) []chromedp.ExecAllocatorOption {
	options := append([]chromedp.ExecAllocatorOption(nil), chromedp.DefaultExecAllocatorOptions[:]...)
	options = append(options,
		chromedp.ExecPath(r.execPath),
		chromedp.UserDataDir(profileDir),
		chromedp.WindowSize(1280, 900),
		chromedp.Flag("mute-audio", true),
		chromedp.Flag("autoplay-policy", "no-user-gesture-required"),
		chromedp.Flag("disable-dev-shm-usage", true),
	)
	if userAgent := strings.TrimSpace(opts.UserAgent); userAgent != "" {
		options = append(options, chromedp.UserAgent(userAgent))
	}
	if rules := hostResolverRules(opts.AllowedDomains); rules != "" {
		options = append(options, chromedp.Flag("host-resolver-rules", rules))
	}
	if os.Geteuid() == 0 {
		// 容器内以 root 运行时 Chromium 必须关闭 setuid sandbox；进程仍受临时 profile 与网络白名单约束。
		options = append(options, chromedp.NoSandbox)
	}
	return options
}

func hostResolverRules(domains []string) string {
	rules := make([]string, 0, len(domains)*2+1)
	for _, domain := range domains {
		domain = strings.Trim(strings.ToLower(strings.TrimSpace(domain)), ".")
		if domain == "" || strings.ContainsAny(domain, ", *") {
			continue
		}
		rules = append(rules, "EXCLUDE "+domain, "EXCLUDE *."+domain)
	}
	if len(rules) == 0 {
		return ""
	}
	return strings.Join(append([]string{"MAP * ~NOTFOUND"}, rules...), ", ")
}

func contextError(parent, runCtx context.Context) error {
	if parent.Err() != nil {
		return parent.Err()
	}
	if errors.Is(runCtx.Err(), context.DeadlineExceeded) {
		return ErrTimeout
	}
	return runCtx.Err()
}

func runOutcome(err error) string {
	switch {
	case err == nil:
		return "success"
	case errors.Is(err, ErrPageRejected):
		return "rejected"
	case errors.Is(err, ErrTimeout), errors.Is(err, context.DeadlineExceeded):
		return "timeout"
	case errors.Is(err, context.Canceled):
		return "canceled"
	case errors.Is(err, ErrUnavailable):
		return "unavailable"
	default:
		return "failed"
	}
}
