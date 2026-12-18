package xiaohongshu

import (
	"bytes"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
)

const initialStateMarker = "window.__INITIAL_STATE__"

const contentUnavailableErrorCode = -510014

var errNativeStateUnavailable = errors.New("xiaohongshu: native note state unavailable")

type xhsInitialState struct {
	Note struct {
		NoteDetailMap     map[string]xhsNoteDetail `json:"noteDetailMap"`
		ServerRequestInfo struct {
			ErrorCode int64 `json:"errorCode"`
		} `json:"serverRequestInfo"`
	} `json:"note"`
	// NoteData 是移动版（H5）作品页的结构：未登录的桌面请求会被跳转到登录页，移动版仍提供作品数据。
	NoteData struct {
		Data struct {
			NoteData *xhsNote `json:"noteData"`
		} `json:"data"`
	} `json:"noteData"`
}

type xhsNoteDetail struct {
	Note xhsNote `json:"note"`
}

type xhsNote struct {
	NoteID       string          `json:"noteId"`
	Type         string          `json:"type"`
	Title        string          `json:"title"`
	Description  string          `json:"desc"`
	Time         json.RawMessage `json:"time"`
	LastUpdateAt json.RawMessage `json:"lastUpdateTime"`
	Tags         []xhsTag        `json:"tagList"`
	User         xhsUser         `json:"user"`
	InteractInfo xhsInteractInfo `json:"interactInfo"`
	Images       []xhsImage      `json:"imageList"`
	Video        xhsVideo        `json:"video"`
}

type xhsTag struct {
	Name string `json:"name"`
}

type xhsUser struct {
	UserID   string `json:"userId"`
	Nickname string `json:"nickname"`
	Avatar   string `json:"avatar"`
}

type xhsInteractInfo struct {
	LikedCount     json.RawMessage `json:"likedCount"`
	CommentCount   json.RawMessage `json:"commentCount"`
	ShareCount     json.RawMessage `json:"shareCount"`
	SharedCount    json.RawMessage `json:"sharedCount"`
	CollectedCount json.RawMessage `json:"collectedCount"`
	CollectCount   json.RawMessage `json:"collectCount"`
}

type xhsImage struct {
	TraceID    string                 `json:"traceId"`
	FileID     string                 `json:"fileId"`
	Width      flexibleFloat          `json:"width"`
	Height     flexibleFloat          `json:"height"`
	URLDefault string                 `json:"urlDefault"`
	URLPre     string                 `json:"urlPre"`
	LivePhoto  *xhsLivePhoto          `json:"livePhoto"`
	LiveStream map[string][]xhsStream `json:"stream"`
	// InfoList 只出现在移动版页面，按场景给出不同尺寸的图片地址。
	InfoList []struct {
		ImageScene string `json:"imageScene"`
		URL        string `json:"url"`
	} `json:"infoList"`
}

// normalizeMobileNote 把移动版图片列表映射到桌面版使用的 urlDefault / urlPre 字段。
func normalizeMobileNote(note xhsNote) xhsNote {
	for i := range note.Images {
		img := &note.Images[i]
		pick := func(scenes ...string) string {
			for _, scene := range scenes {
				for _, info := range img.InfoList {
					if strings.EqualFold(info.ImageScene, scene) && strings.TrimSpace(info.URL) != "" {
						return info.URL
					}
				}
			}
			return ""
		}
		if img.URLDefault == "" {
			img.URLDefault = pick("WB_DFT", "H5_DTL", "CRD_WM_WEBP", "WB_PRV", "H5_PRV")
			if img.URLDefault == "" && len(img.InfoList) > 0 {
				img.URLDefault = img.InfoList[0].URL
			}
		}
		if img.URLPre == "" {
			img.URLPre = pick("WB_PRV", "H5_PRV")
		}
	}
	return note
}

type xhsLivePhoto struct {
	Media   xhsMedia `json:"media"`
	present bool
}

func (p *xhsLivePhoto) UnmarshalJSON(data []byte) error {
	trimmed := bytes.TrimSpace(data)
	if bytes.Equal(trimmed, []byte("true")) {
		p.present = true
		return nil
	}
	if len(trimmed) == 0 || trimmed[0] != '{' {
		return nil
	}
	type plainLivePhoto xhsLivePhoto
	var value plainLivePhoto
	if err := json.Unmarshal(trimmed, &value); err != nil {
		return err
	}
	*p = xhsLivePhoto(value)
	p.present = true
	return nil
}

type xhsVideo struct {
	Consumer struct {
		OriginVideoKey string `json:"originVideoKey"`
	} `json:"consumer"`
	Media xhsMedia `json:"media"`
}

type xhsMedia struct {
	Stream map[string][]xhsStream `json:"stream"`
}

type xhsStream struct {
	MasterURL   string        `json:"masterUrl"`
	BackupURLs  []string      `json:"backupUrls"`
	Width       flexibleFloat `json:"width"`
	Height      flexibleFloat `json:"height"`
	FPS         flexibleFloat `json:"fps"`
	Duration    flexibleFloat `json:"duration"`
	QualityType string        `json:"qualityType"`
	Size        flexibleFloat `json:"size"`
}

type flexibleFloat float64

func (n *flexibleFloat) UnmarshalJSON(data []byte) error {
	value := strings.Trim(strings.TrimSpace(string(data)), `"`)
	if value == "" || value == "null" {
		return nil
	}
	parsed, err := strconv.ParseFloat(value, 64)
	if err != nil {
		return nil
	}
	*n = flexibleFloat(parsed)
	return nil
}

func parseNativeNote(page []byte, expectedNoteID string) (xhsNote, error) {
	stateJSON, err := initialStateJSON(page)
	if err != nil {
		return xhsNote{}, err
	}
	var state xhsInitialState
	if err := json.Unmarshal(replaceBareUndefined(stateJSON), &state); err != nil {
		return xhsNote{}, errNativeStateUnavailable
	}
	if state.Note.ServerRequestInfo.ErrorCode == contentUnavailableErrorCode {
		return xhsNote{}, ErrContentUnavailable
	}
	if expectedNoteID != "" {
		if detail, ok := state.Note.NoteDetailMap[expectedNoteID]; ok {
			if detail.Note.NoteID == "" {
				detail.Note.NoteID = expectedNoteID
			}
			return detail.Note, nil
		}
		for key, detail := range state.Note.NoteDetailMap {
			if detail.Note.NoteID == expectedNoteID {
				if detail.Note.NoteID == "" {
					detail.Note.NoteID = key
				}
				return detail.Note, nil
			}
		}
	}
	if mobile := state.NoteData.Data.NoteData; mobile != nil && mobile.NoteID != "" && (expectedNoteID == "" || mobile.NoteID == expectedNoteID) {
		return normalizeMobileNote(*mobile), nil
	}
	if expectedNoteID == "" && len(state.Note.NoteDetailMap) == 1 {
		for key, detail := range state.Note.NoteDetailMap {
			if detail.Note.NoteID == "" {
				detail.Note.NoteID = key
			}
			return detail.Note, nil
		}
	}
	return xhsNote{}, errNativeStateUnavailable
}

func initialStateJSON(page []byte) ([]byte, error) {
	marker := bytes.Index(page, []byte(initialStateMarker))
	if marker < 0 {
		return nil, errNativeStateUnavailable
	}
	startOffset := marker + len(initialStateMarker)
	relativeStart := bytes.IndexByte(page[startOffset:], '{')
	if relativeStart < 0 {
		return nil, errNativeStateUnavailable
	}
	start := startOffset + relativeStart
	depth := 0
	inString := false
	escaped := false
	for index := start; index < len(page); index++ {
		char := page[index]
		if inString {
			if escaped {
				escaped = false
				continue
			}
			if char == '\\' {
				escaped = true
				continue
			}
			if char == '"' {
				inString = false
			}
			continue
		}
		switch char {
		case '"':
			inString = true
		case '{':
			depth++
		case '}':
			depth--
			if depth == 0 {
				return page[start : index+1], nil
			}
		}
	}
	return nil, errNativeStateUnavailable
}

func replaceBareUndefined(value []byte) []byte {
	const token = "undefined"
	var out bytes.Buffer
	out.Grow(len(value))
	inString := false
	escaped := false
	for index := 0; index < len(value); {
		char := value[index]
		if inString {
			out.WriteByte(char)
			index++
			if escaped {
				escaped = false
				continue
			}
			if char == '\\' {
				escaped = true
			} else if char == '"' {
				inString = false
			}
			continue
		}
		if char == '"' {
			inString = true
			out.WriteByte(char)
			index++
			continue
		}
		if bytes.HasPrefix(value[index:], []byte(token)) && tokenBoundary(value, index-1) && tokenBoundary(value, index+len(token)) {
			out.WriteString("null")
			index += len(token)
			continue
		}
		out.WriteByte(char)
		index++
	}
	return out.Bytes()
}

func tokenBoundary(value []byte, index int) bool {
	if index < 0 || index >= len(value) {
		return true
	}
	char := value[index]
	return !((char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z') || (char >= '0' && char <= '9') || char == '_' || char == '$')
}

func rawInt64(value json.RawMessage) *int64 {
	trimmed := strings.Trim(strings.TrimSpace(string(value)), `"`)
	if trimmed == "" || trimmed == "null" {
		return nil
	}
	parsed, err := strconv.ParseInt(trimmed, 10, 64)
	if err != nil {
		return nil
	}
	return &parsed
}
