package douyin

import (
	"context"
	"fmt"
	"strings"

	"vora-agent/content-resolver/internal/adapter"
)

// ContentAdapter 是 VP-10 统一内容契约的 Douyin 实现。
type ContentAdapter struct {
	client *Client
}

// NewContentAdapter 构造统一内容 resolver。
func NewContentAdapter(client *Client) *ContentAdapter {
	return &ContentAdapter{client: client}
}

// Resolve 返回视频、图文或 Live Photo 的统一内容模型。
func (a *ContentAdapter) Resolve(ctx context.Context, input adapter.Input) (adapter.ResolvedContent, error) {
	rawInput := input.URL
	if strings.TrimSpace(rawInput) == "" {
		rawInput = input.RawInput
	}
	if a == nil || a.client == nil {
		return adapter.ResolvedContent{}, fmt.Errorf("douyin: resolver unavailable")
	}
	return a.client.ResolveContent(ctx, rawInput)
}

var _ adapter.ContentResolver = (*ContentAdapter)(nil)
