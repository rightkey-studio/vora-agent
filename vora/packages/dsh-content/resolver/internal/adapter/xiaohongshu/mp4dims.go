package xiaohongshu

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"io"
	"net/http"
	"strconv"
	"time"

	safeclient "vora-agent/content-resolver/internal/client"
)

// 原始上传视频没有元数据，宽高只能从文件本身读取。MP4 的 moov 盒子位于文件开头或结尾，
// 只用 Range 请求读取两端各一小段，不下载整个文件。

const (
	mp4HeadBytes = 512 << 10
	mp4TailBytes = 2 << 20
)

// mp4Dimensions 读取视频轨道的显示宽高（已按旋转矩阵换算）。
func (c *Client) mp4Dimensions(ctx context.Context, mediaURL, referer string) (int32, int32, error) {
	if c.mp4Probe != nil {
		return c.mp4Probe(ctx, mediaURL)
	}
	if c.probeMedia != nil {
		// 媒体探测被替换（测试）时不发真实网络请求。
		return 0, 0, errors.New("xiaohongshu: video dimensions unavailable")
	}
	if !safeclient.AllowedMediaURL(mediaURL, c.AllowPrivateNetworks) {
		return 0, 0, errors.New("xiaohongshu: blocked media host")
	}
	for _, byteRange := range []string{"bytes=0-" + strconv.Itoa(mp4HeadBytes-1), "bytes=-" + strconv.Itoa(mp4TailBytes)} {
		data, err := c.rangeGet(ctx, mediaURL, referer, byteRange)
		if err != nil {
			continue
		}
		if w, h, ok := parseMP4Dimensions(data); ok {
			return w, h, nil
		}
	}
	return 0, 0, errors.New("xiaohongshu: video dimensions unavailable")
}

func (c *Client) rangeGet(ctx context.Context, mediaURL, referer, byteRange string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, mediaURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Range", byteRange)
	req.Header.Set("User-Agent", mediaUserAgent)
	if referer != "" {
		req.Header.Set("Referer", referer)
	}
	client := c.HTTPClient
	if client == nil {
		client = http.DefaultClient
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusPartialContent {
		// 不支持 Range 的服务器会返回整个文件，这里不读取。
		return nil, errors.New("xiaohongshu: range not supported")
	}
	return io.ReadAll(io.LimitReader(resp.Body, mp4TailBytes+1))
}

// parseMP4Dimensions 在一段 MP4 数据里找到 moov，返回第一条有宽高的轨道（即视频轨道）的显示尺寸。
func parseMP4Dimensions(data []byte) (int32, int32, bool) {
	for offset := 0; ; {
		i := bytes.Index(data[offset:], []byte("moov"))
		if i < 0 {
			return 0, 0, false
		}
		start := offset + i - 4
		offset += i + 4
		if start < 0 {
			continue
		}
		size := int(binary.BigEndian.Uint32(data[start:]))
		if size < 8 || start+size > len(data) {
			continue
		}
		if w, h, ok := videoTrackDimensions(data[start+8 : start+size]); ok {
			return w, h, true
		}
	}
}

func videoTrackDimensions(moov []byte) (int32, int32, bool) {
	for _, trak := range childBoxes(moov, "trak") {
		for _, tkhd := range childBoxes(trak, "tkhd") {
			if w, h, ok := tkhdDimensions(tkhd); ok {
				return w, h, true
			}
		}
	}
	return 0, 0, false
}

func childBoxes(payload []byte, kind string) [][]byte {
	var out [][]byte
	for pos := 0; pos+8 <= len(payload); {
		size := int(binary.BigEndian.Uint32(payload[pos:]))
		header := 8
		if size == 1 && pos+16 <= len(payload) {
			size = int(binary.BigEndian.Uint64(payload[pos+8:]))
			header = 16
		}
		if size < header || pos+size > len(payload) {
			break
		}
		if string(payload[pos+4:pos+8]) == kind {
			out = append(out, payload[pos+header:pos+size])
		}
		pos += size
	}
	return out
}

// tkhdDimensions 读取 tkhd 中 16.16 定点数宽高；矩阵表示旋转 90/270 度时交换宽高。
func tkhdDimensions(tkhd []byte) (int32, int32, bool) {
	if len(tkhd) < 4 {
		return 0, 0, false
	}
	matrixAt, widthAt := 40, 76 // version 0
	if tkhd[0] == 1 {
		matrixAt, widthAt = 52, 88
	}
	if len(tkhd) < widthAt+8 {
		return 0, 0, false
	}
	w := int32(binary.BigEndian.Uint32(tkhd[widthAt:]) >> 16)
	h := int32(binary.BigEndian.Uint32(tkhd[widthAt+4:]) >> 16)
	if w <= 0 || h <= 0 {
		return 0, 0, false
	}
	b := int32(binary.BigEndian.Uint32(tkhd[matrixAt+4:]))
	if b != 0 {
		w, h = h, w
	}
	return w, h, true
}
