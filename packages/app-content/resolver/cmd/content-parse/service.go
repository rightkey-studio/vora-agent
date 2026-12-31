package main

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"os"
	"slices"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"vora-agent/content-resolver/internal/adapter"
)

const maxLinks = 20

// service owns the records: it runs one job per download and answers the Host.
type service struct {
	engine
	store     *store
	downloads string
	ctx       context.Context
	cancel    context.CancelFunc
	mu        sync.Mutex
	records   map[string]*stored
	jobs      map[string]*job
	moved     map[string]string
	readSlots chan struct{}
	saveSlots chan struct{}
	naming    sync.Mutex
	wg        sync.WaitGroup
	login     loginState
}

func openService(dir, downloads string, e engine) (*service, error) {
	st, records, err := openStore(dir)
	if err != nil {
		return nil, err
	}
	sweep(downloads)
	ctx, cancel := context.WithCancel(context.Background())
	s := &service{engine: e, store: st, downloads: downloads, ctx: ctx, cancel: cancel, records: map[string]*stored{}, jobs: map[string]*job{}, moved: map[string]string{},
		readSlots: make(chan struct{}, 4), saveSlots: make(chan struct{}, 2)}
	if e.tiktok != nil {
		e.tiktok.LoginCookie = s.tiktokCookie
	}
	for i := range records {
		rec := &records[i]
		s.records[rec.ID] = rec
		switch rec.State {
		case stateParsing, stateSaving:
			// The last run ended in the middle of it. Addresses may have expired since, so it starts with the link again.
			_ = s.start(rec, nil)
		case stateDone, statePartial:
			// Read by an earlier version, which put no files into the download folder.
			if len(rec.Files) == 0 {
				rec.State, rec.Problem = stateStopped, nil
			}
		}
	}
	return s, nil
}

func (s *service) close() {
	s.cancel()
	s.wg.Wait()
	s.store.close()
}

func newID() string {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b[:])
}

func sourceKey(in adapter.Input) string {
	if in.CanonicalURL != "" {
		return string(in.Platform) + "\x00" + in.CanonicalURL
	}
	return string(in.Platform) + "\x00" + in.URL
}

// submit downloads every link in the text. A link whose files are all there is only named, so the client can lead to it;
// one that was stopped, failed or lost its files is taken up again. `only` asks for one picture of a single link.
func (s *service) submit(text string, only *int) (created []Record, existing []string, problem *Problem) {
	inputs := extract(text)
	if len(inputs) == 0 {
		return nil, nil, &Problem{Code: "no-link", Message: "没有找到能下载的链接"}
	}
	if len(inputs) > maxLinks {
		return nil, nil, &Problem{Code: "too-many-links", Message: "一次最多下载 " + strconv.Itoa(maxLinks) + " 个链接，这次有 " + strconv.Itoa(len(inputs)) + " 个"}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	known := map[string]string{}
	for id, rec := range s.records {
		known[sourceKey(rec.Source)] = id
	}
	full := &Problem{Code: "storage", Message: "没能写入下载记录，检查磁盘空间后重试"}
	var asked []int
	if only != nil {
		asked = []int{*only}
	}
	now := time.Now()
	for i, input := range inputs {
		// Links pasted together keep their pasted order at the top of the list.
		at := now.Add(-time.Duration(i) * time.Millisecond)
		if id, ok := known[sourceKey(input)]; ok {
			rec := s.records[id]
			_, busy := s.jobs[id]
			if busy || rec.has(asked) {
				existing = append(existing, id)
				continue
			}
			rec.want(only)
			rec.UpdatedAt = at
			if s.start(rec, nil) != nil {
				return nil, nil, full
			}
			created = append(created, s.view(rec))
			continue
		}
		rec := &stored{Record: Record{ID: newID(), Input: input.URL, Platform: string(input.Platform), Media: []Media{}, Only: asked, CreatedAt: at, UpdatedAt: at}, Source: input}
		s.records[rec.ID] = rec
		if s.start(rec, nil) != nil {
			delete(s.records, rec.ID)
			return nil, nil, full
		}
		known[sourceKey(input)] = rec.ID
		created = append(created, s.view(rec))
	}
	return created, existing, nil
}

// want widens what the record is to have: one more picture, or without one the whole work.
func (rec *stored) want(only *int) {
	switch {
	case only == nil:
		rec.Only = nil
	case len(rec.Only) > 0 && !slices.Contains(rec.Only, *only):
		rec.Only = append(slices.Clone(rec.Only), *only)
	case len(rec.Only) == 0 && len(rec.here()) == 0:
		rec.Only = []int{*only}
	}
}

// stop ends a download. What already arrived stays; a fresh copy of a finished one goes back to that.
func (s *service) stop(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	j, ok := s.jobs[id]
	if !ok {
		return false
	}
	j.cancel()
	delete(s.jobs, id)
	rec := s.records[id]
	if j.restore != nil {
		*rec = *j.restore
	} else {
		rec.State, rec.Problem, rec.UpdatedAt = stateStopped, nil, time.Now()
	}
	_ = s.store.put(*rec)
	return true
}

// again is what a record is asked for once more: nothing for what is missing (or a fresh copy when nothing is), All for
// the whole work, Only for one more picture, Variant for another version of the video.
type again struct {
	All     bool `json:"all"`
	Only    *int `json:"only"`
	Variant *int `json:"variant"`
}

// restart downloads a record again. It reads the link anew, because the platforms' addresses expire.
func (s *service) restart(id string, ask again) (*Record, *Problem) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.records[id]
	if !ok {
		return nil, &Problem{Code: "missing", Message: "这条记录已经移除"}
	}
	if _, busy := s.jobs[id]; busy {
		view := s.view(rec)
		return &view, nil
	}
	var restore *stored
	before := *rec
	switch {
	case ask.All || ask.Only != nil:
		rec.want(ask.Only)
	case ask.Variant != nil || rec.complete():
		if ask.Variant != nil {
			chosen := -1
			for i, m := range rec.Media {
				if m.Type == "video" && m.Role != "live-motion" && *ask.Variant >= 0 && *ask.Variant < len(m.Variants) {
					chosen = i
					break
				}
			}
			if chosen < 0 {
				return nil, &Problem{Code: "missing", Message: "没有这个版本"}
			}
			version := pickOf(rec.Media[chosen].Variants[*ask.Variant])
			rec.Pick = &version
		}
		if before.complete() {
			before.State, before.Problem = stateDone, nil
			restore = &before
		}
		rec.Files = nil
	}
	rec.UpdatedAt = time.Now()
	if s.start(rec, restore) != nil {
		*rec = before
		return nil, &Problem{Code: "storage", Message: "没能写入下载记录，检查磁盘空间后重试"}
	}
	view := s.view(rec)
	return &view, nil
}

// remove forgets records. The files in the download folder are the person's and stay.
func (s *service) remove(ids []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	known := []string{}
	for _, id := range ids {
		if _, ok := s.records[id]; ok && !slices.Contains(known, id) {
			known = append(known, id)
		}
	}
	if len(known) == 0 {
		return nil
	}
	if err := s.store.remove(known); err != nil {
		return err
	}
	for _, id := range known {
		if j, busy := s.jobs[id]; busy {
			j.cancel()
			delete(s.jobs, id)
		}
		delete(s.records, id)
		_ = os.Remove(s.store.coverPath(id))
	}
	return nil
}

// view is the record as the client sees it now. Called with s.mu held.
func (s *service) view(rec *stored) Record {
	out := rec.Record
	out.Media = slices.Clone(rec.Media)
	here := false
	for i := range out.Media {
		out.Media[i].Saved = exists(rec.Files[i])
		here = here || out.Media[i].Saved
	}
	out.Gone = (rec.State == stateDone || rec.State == statePartial) && !here
	if j, busy := s.jobs[rec.ID]; busy && rec.State == stateSaving {
		out.Progress = &Progress{Got: j.got.Load(), Total: j.total.Load(), Unit: "items"}
		if rec.Content.Kind == "video" {
			out.Progress.Unit = "bytes"
		}
	}
	return out
}

// files is where a record's files are. Only the Host asks; the page never learns a path.
func (s *service) files(id string) ([]string, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.records[id]
	if !ok {
		return nil, false
	}
	return rec.here(), true
}

func (s *service) list() ([]Record, map[string]string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]Record, 0, len(s.records))
	for _, rec := range s.records {
		out = append(out, s.view(rec))
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].UpdatedAt.Equal(out[j].UpdatedAt) {
			return out[i].ID > out[j].ID
		}
		return out[i].UpdatedAt.After(out[j].UpdatedAt)
	})
	moved := make(map[string]string, len(s.moved))
	for from, to := range s.moved {
		moved[from] = to
	}
	return out, moved
}

func (s *service) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "browser": s.browserAvailable})
	})
	mux.HandleFunc("GET /records", func(w http.ResponseWriter, r *http.Request) {
		records, moved := s.list()
		writeJSON(w, http.StatusOK, map[string]any{"records": records, "moved": moved})
	})
	mux.HandleFunc("POST /parse", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Text string `json:"text"`
			Only *int   `json:"only"`
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&body) != nil {
			writeProblem(w, http.StatusBadRequest, &Problem{Code: "too-long", Message: "粘贴的内容太长，分几次粘贴"})
			return
		}
		created, existing, problem := s.submit(body.Text, body.Only)
		if problem != nil {
			writeProblem(w, http.StatusBadRequest, problem)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"created": orEmpty(created), "existing": orEmpty(existing)})
	})
	mux.HandleFunc("POST /records/{id}/stop", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"stopped": s.stop(r.PathValue("id"))})
	})
	mux.HandleFunc("POST /records/{id}/again", func(w http.ResponseWriter, r *http.Request) {
		var ask again
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<10)).Decode(&ask) != nil {
			writeProblem(w, http.StatusBadRequest, &Problem{Code: "invalid", Message: "下载请求无效"})
			return
		}
		rec, problem := s.restart(r.PathValue("id"), ask)
		if problem != nil {
			writeProblem(w, http.StatusConflict, problem)
			return
		}
		writeJSON(w, http.StatusOK, rec)
	})
	mux.HandleFunc("GET /records/{id}/files", func(w http.ResponseWriter, r *http.Request) {
		paths, ok := s.files(r.PathValue("id"))
		if !ok {
			writeProblem(w, http.StatusNotFound, &Problem{Code: "missing", Message: "这条记录已经移除"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"paths": paths})
	})
	mux.HandleFunc("POST /records/delete", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			IDs []string `json:"ids"`
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&body) != nil {
			writeProblem(w, http.StatusBadRequest, &Problem{Code: "invalid", Message: "移除请求无效"})
			return
		}
		if err := s.remove(body.IDs); err != nil {
			writeProblem(w, http.StatusInternalServerError, &Problem{Code: "storage", Message: "没能移除记录，检查磁盘后重试"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	})
	mux.HandleFunc("GET /media/{id}/{media}/{variant}", s.media)
	mux.HandleFunc("GET /tiktok/login", s.loginStatus)
	mux.HandleFunc("POST /tiktok/login", s.startLogin)
	mux.HandleFunc("DELETE /tiktok/login", s.clearLogin)
	return mux
}

// media serves one file: the saved one when it is there, a cover from its own copy, anything else from the platform,
// with ranges for seeking.
func (s *service) media(w http.ResponseWriter, r *http.Request) {
	mi, err1 := strconv.Atoi(r.PathValue("media"))
	vi, err2 := strconv.Atoi(r.PathValue("variant"))
	s.mu.Lock()
	rec, ok := s.records[r.PathValue("id")]
	var a asset
	var found bool
	local := []string{}
	if ok && err1 == nil && err2 == nil {
		if a, found = rec.Assets[assetKey(mi, vi)]; found && rec.Media[mi].Default == vi {
			local = append(local, rec.Files[mi])
			if mi == rec.cover() {
				local = append(local, s.store.coverPath(rec.ID))
			}
		}
	}
	s.mu.Unlock()
	if !found {
		writeProblem(w, http.StatusNotFound, &Problem{Code: "missing", Message: "找不到这个文件，记录可能已经移除"})
		return
	}
	if a.Mime != "" {
		w.Header().Set("Content-Type", a.Mime)
	}
	for _, path := range local {
		if serveLocal(w, r, path) {
			return
		}
	}
	resp, err := s.openMedia(r.Context(), a, r.Header.Get("Range"))
	if err != nil {
		writeProblem(w, http.StatusBadGateway, &Problem{Code: "expired", Message: "文件不在这台电脑上，平台的地址也已失效"})
		return
	}
	defer resp.Body.Close()
	for _, h := range []string{"Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "Last-Modified", "ETag"} {
		if v := resp.Header.Get(h); v != "" {
			w.Header().Set(h, v)
		}
	}
	w.WriteHeader(resp.StatusCode)
	_, _ = io.Copy(w, resp.Body)
}

func serveLocal(w http.ResponseWriter, r *http.Request, path string) bool {
	if path == "" {
		return false
	}
	f, err := os.Open(path)
	if err != nil {
		return false
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || !info.Mode().IsRegular() {
		return false
	}
	http.ServeContent(w, r, "", info.ModTime(), f)
	return true
}

func orEmpty[T any](items []T) []T {
	if items == nil {
		return []T{}
	}
	return items
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func writeProblem(w http.ResponseWriter, status int, p *Problem) {
	writeJSON(w, status, map[string]any{"problem": p})
}

// guard admits only loopback requests that carry this run's token: the port is reachable by every local process.
func guard(token string, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, err := net.SplitHostPort(r.Host)
		if err != nil {
			host = r.Host
		}
		given := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
		if host != "127.0.0.1" || subtle.ConstantTimeCompare([]byte(given), []byte(token)) != 1 {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		next.ServeHTTP(w, r)
	})
}
