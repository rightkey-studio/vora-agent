package main

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"vora-agent/content-resolver/internal/adapter"
)

const maxLinks = 20

// service owns the records: it starts one job per link, saves each record's default files, and answers the Host.
type service struct {
	engine
	store     *store
	ctx       context.Context
	cancel    context.CancelFunc
	mu        sync.Mutex
	records   map[string]*stored
	jobs      map[string]*job
	moved     map[string]string
	readSlots chan struct{}
	saveSlots chan struct{}
	wg        sync.WaitGroup
	login     loginState
}

// job is one reading in flight. restore is the record as it was before a re-read, nil for a new link.
type job struct {
	cancel  context.CancelFunc
	restore *stored
}

func openService(dir string, e engine) (*service, error) {
	st, records, err := openStore(dir)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithCancel(context.Background())
	s := &service{engine: e, store: st, ctx: ctx, cancel: cancel, records: map[string]*stored{}, jobs: map[string]*job{}, moved: map[string]string{},
		readSlots: make(chan struct{}, 4), saveSlots: make(chan struct{}, 2)}
	if e.tiktok != nil {
		e.tiktok.LoginCookie = s.tiktokCookie
	}
	for i := range records {
		rec := records[i]
		s.records[rec.ID] = &rec
		switch rec.State {
		case stateParsing:
			// The run that was reading it ended; the reading is lost, the link is not.
			if rec.Content == nil {
				rec.State, rec.Problem = stateFailed, &Problem{Code: "interrupted", Message: "解析被中断了，重新解析即可。"}
			} else {
				rec.State, rec.Problem = statePartial, saveProblem(rec.Media)
				if rec.Problem == nil {
					rec.State = stateDone
				}
			}
			_ = st.put(rec)
		case stateSaving:
			s.startSave(rec.ID)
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

// submit creates a parsing record per new link. A link already on the list is not read twice: its record is named
// instead, and the client takes the person to it.
func (s *service) submit(text string) (created []Record, existing []string, problem *Problem) {
	inputs := extract(text)
	if len(inputs) == 0 {
		return nil, nil, &Problem{Code: "no-link", Message: "没有找到能解析的链接。粘贴抖音、小红书、哔哩哔哩或 TikTok 的分享链接或整段分享文案。"}
	}
	if len(inputs) > maxLinks {
		return nil, nil, &Problem{Code: "too-many-links", Message: "一次最多解析 " + strconv.Itoa(maxLinks) + " 个链接，这次有 " + strconv.Itoa(len(inputs)) + " 个。分几次粘贴即可。"}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	known := map[string]string{}
	for id, rec := range s.records {
		if rec.State != stateFailed {
			known[sourceKey(rec.Source)] = id
		}
	}
	now := time.Now()
	for i, input := range inputs {
		if id, ok := known[sourceKey(input)]; ok {
			existing = append(existing, id)
			continue
		}
		rec := &stored{Record: Record{ID: newID(), Input: input.URL, Platform: string(input.Platform), State: stateParsing, Media: []Media{},
			// Links pasted together keep their pasted order at the top of the list.
			CreatedAt: now.Add(-time.Duration(i) * time.Millisecond), UpdatedAt: now}, Source: input}
		if err := s.store.put(*rec); err != nil {
			return nil, nil, &Problem{Code: "storage", Message: "解析记录没能写入本机，这次没有开始解析。检查磁盘空间后重试。"}
		}
		s.records[rec.ID] = rec
		known[sourceKey(input)] = rec.ID
		s.startRead(rec.ID, nil)
		created = append(created, rec.Record)
	}
	return created, existing, nil
}

// startRead must be called with s.mu held.
func (s *service) startRead(id string, restore *stored) {
	ctx, cancel := context.WithTimeout(s.ctx, 5*time.Minute)
	s.jobs[id] = &job{cancel: cancel, restore: restore}
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		defer cancel()
		select {
		case s.readSlots <- struct{}{}:
		case <-ctx.Done():
			return
		}
		defer func() { <-s.readSlots }()
		s.mu.Lock()
		rec, ok := s.records[id]
		var input adapter.Input
		if ok {
			input = rec.Source
		}
		s.mu.Unlock()
		if !ok {
			return
		}
		content, err := s.resolve(ctx, input)
		s.finishRead(id, ctx, content, err)
	}()
}

func (s *service) finishRead(id string, ctx context.Context, content adapter.ResolvedContent, err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	j, ok := s.jobs[id]
	rec, exists := s.records[id]
	// A stopped or deleted reading has already been settled by whoever stopped it.
	if !ok || !exists || ctx.Err() == context.Canceled {
		return
	}
	delete(s.jobs, id)
	now := time.Now()
	if err != nil {
		log.Printf("read %s %s: %v", rec.Platform, rec.Input, err)
		if j.restore != nil {
			*rec = *j.restore
		}
		rec.State, rec.Problem, rec.UpdatedAt = stateFailed, problemOf(rec.Platform, err), now
		if rec.Content != nil {
			// A re-read that fails leaves the earlier result in place and says why the new reading failed.
			rec.State = statePartial
			if saveProblem(rec.Media) == nil {
				rec.State = stateDone
			}
		}
		_ = s.store.put(*rec)
		return
	}
	var cookie func(string) string
	if s.tiktok != nil {
		cookie = s.tiktok.MediaCookie
	}
	rec.fill(content, s.mediaAllowed, cookie)
	rec.State, rec.Problem, rec.UpdatedAt = stateSaving, nil, now
	// The same work reached through another link is one record: the earlier one takes the fresh reading.
	if content.PlatformContentID != "" {
		for otherID, other := range s.records {
			if otherID == id || other.Platform != rec.Platform || other.Content == nil || other.Content.ID != content.PlatformContentID {
				continue
			}
			if _, busy := s.jobs[otherID]; busy {
				continue
			}
			kept := *rec
			kept.ID, kept.CreatedAt, kept.Source = other.ID, other.CreatedAt, other.Source
			*other = kept
			delete(s.records, id)
			s.moved[id] = otherID
			_ = s.store.put(*other)
			_ = s.store.remove([]string{id})
			s.startSave(otherID)
			return
		}
	}
	_ = s.store.put(*rec)
	s.startSave(id)
}

// startSave copies the default file of every media into the data directory: the platform's addresses expire, the
// saved copy does not. Called with s.mu held or before the service is shared.
func (s *service) startSave(id string) {
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		select {
		case s.saveSlots <- struct{}{}:
		case <-s.ctx.Done():
			return
		}
		defer func() { <-s.saveSlots }()
		s.mu.Lock()
		rec, ok := s.records[id]
		if !ok || rec.State != stateSaving {
			s.mu.Unlock()
			return
		}
		media := append([]Media(nil), rec.Media...)
		assets := rec.Assets
		s.mu.Unlock()
		for i := range media {
			a, ok := assets[assetKey(i, media[i].Default)]
			if !ok {
				continue
			}
			ctx, cancel := context.WithTimeout(s.ctx, 10*time.Minute)
			err := s.saveFile(ctx, a)
			cancel()
			if s.ctx.Err() != nil {
				return
			}
			if err != nil {
				log.Printf("save %s: %v", a.Filename, err)
			}
			media[i].Saved = err == nil
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		rec, ok = s.records[id]
		// A re-read or delete that began meanwhile owns the record now.
		if !ok || rec.State != stateSaving || len(rec.Media) != len(media) {
			return
		}
		rec.Media, rec.UpdatedAt = media, time.Now()
		rec.State, rec.Problem = stateDone, saveProblem(media)
		if rec.Problem != nil {
			rec.State = statePartial
		}
		_ = s.store.put(*rec)
	}()
}

func (s *service) saveFile(ctx context.Context, a asset) error {
	path := s.store.mediaPath(a)
	if info, err := os.Stat(path); err == nil && info.Size() > 0 {
		return nil
	}
	resp, err := s.openMedia(ctx, a, "")
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	tmp, err := os.CreateTemp(filepath.Dir(path), "pending-*")
	if err != nil {
		return err
	}
	name := tmp.Name()
	defer os.Remove(name)
	defer tmp.Close()
	n, err := io.Copy(tmp, io.LimitReader(resp.Body, (2<<30)+1))
	if err != nil {
		return err
	}
	if n == 0 || n > 2<<30 {
		return errors.New("media is empty or larger than 2 GB")
	}
	if resp.ContentLength >= 0 && n != resp.ContentLength {
		return errors.New("media download incomplete")
	}
	if err = tmp.Sync(); err != nil {
		return err
	}
	if err = tmp.Close(); err != nil {
		return err
	}
	return os.Rename(name, path)
}

// stop ends a reading. A new link disappears; a re-read returns to the result it had.
func (s *service) stop(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	j, ok := s.jobs[id]
	if !ok {
		return false
	}
	j.cancel()
	delete(s.jobs, id)
	if j.restore == nil {
		delete(s.records, id)
		_ = s.store.remove([]string{id})
		return true
	}
	rec := s.records[id]
	*rec = *j.restore
	_ = s.store.put(*rec)
	return true
}

// reread reads a record's link again, which also renews every file address; 重新保存 is this too.
func (s *service) reread(id string) (*Record, *Problem) {
	s.mu.Lock()
	defer s.mu.Unlock()
	rec, ok := s.records[id]
	if !ok {
		return nil, &Problem{Code: "missing", Message: "这条记录已经删除。"}
	}
	if _, busy := s.jobs[id]; busy {
		view := rec.Record
		return &view, nil
	}
	var restore *stored
	if rec.Content != nil {
		before := *rec
		before.State = stateDone
		if p := saveProblem(before.Media); p != nil {
			before.State, before.Problem = statePartial, p
		} else {
			before.Problem = nil
		}
		restore = &before
	}
	rec.State, rec.Problem, rec.UpdatedAt = stateParsing, nil, time.Now()
	_ = s.store.put(*rec)
	s.startRead(id, restore)
	view := rec.Record
	return &view, nil
}

// remove deletes records and every saved file no remaining record uses.
func (s *service) remove(ids []string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	gone := map[string]bool{}
	removed := []*stored{}
	for _, id := range ids {
		rec, ok := s.records[id]
		if !ok || gone[id] {
			continue
		}
		if j, busy := s.jobs[id]; busy {
			j.cancel()
			delete(s.jobs, id)
		}
		gone[id] = true
		removed = append(removed, rec)
		delete(s.records, id)
	}
	if len(removed) == 0 {
		return nil
	}
	list := make([]string, 0, len(gone))
	for id := range gone {
		list = append(list, id)
	}
	if err := s.store.remove(list); err != nil {
		return err
	}
	inUse := map[string]bool{}
	for _, rec := range s.records {
		for _, a := range rec.Assets {
			inUse[s.store.mediaPath(a)] = true
		}
	}
	for _, rec := range removed {
		for _, a := range rec.Assets {
			if path := s.store.mediaPath(a); !inUse[path] {
				_ = os.Remove(path)
			}
		}
	}
	return nil
}

func (s *service) list() ([]Record, map[string]string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]Record, 0, len(s.records))
	for _, rec := range s.records {
		out = append(out, rec.Record)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].CreatedAt.Equal(out[j].CreatedAt) {
			return out[i].ID > out[j].ID
		}
		return out[i].CreatedAt.After(out[j].CreatedAt)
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
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&body) != nil {
			writeProblem(w, http.StatusBadRequest, &Problem{Code: "too-long", Message: "粘贴的内容超过 64 KB，分几次粘贴即可。"})
			return
		}
		created, existing, problem := s.submit(body.Text)
		if problem != nil {
			writeProblem(w, http.StatusBadRequest, problem)
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"created": orEmpty(created), "existing": orEmpty(existing)})
	})
	mux.HandleFunc("POST /records/{id}/stop", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, map[string]any{"stopped": s.stop(r.PathValue("id"))})
	})
	mux.HandleFunc("POST /records/{id}/reread", func(w http.ResponseWriter, r *http.Request) {
		rec, problem := s.reread(r.PathValue("id"))
		if problem != nil {
			writeProblem(w, http.StatusNotFound, problem)
			return
		}
		writeJSON(w, http.StatusOK, rec)
	})
	mux.HandleFunc("POST /records/delete", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			IDs []string `json:"ids"`
		}
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20)).Decode(&body) != nil {
			writeProblem(w, http.StatusBadRequest, &Problem{Code: "invalid", Message: "删除请求无效。"})
			return
		}
		if err := s.remove(body.IDs); err != nil {
			writeProblem(w, http.StatusInternalServerError, &Problem{Code: "storage", Message: "没能从本机删除，检查磁盘后重试。"})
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

// media serves one file: the saved copy when there is one, otherwise the platform's, with ranges for seeking.
func (s *service) media(w http.ResponseWriter, r *http.Request) {
	mi, err1 := strconv.Atoi(r.PathValue("media"))
	vi, err2 := strconv.Atoi(r.PathValue("variant"))
	s.mu.Lock()
	rec, ok := s.records[r.PathValue("id")]
	var a asset
	var found bool
	if ok && err1 == nil && err2 == nil {
		a, found = rec.Assets[assetKey(mi, vi)]
	}
	s.mu.Unlock()
	if !found {
		writeProblem(w, http.StatusNotFound, &Problem{Code: "missing", Message: "找不到这个文件，记录可能已经删除。"})
		return
	}
	if a.Mime != "" {
		w.Header().Set("Content-Type", a.Mime)
	}
	if f, err := os.Open(s.store.mediaPath(a)); err == nil {
		defer f.Close()
		if info, err := f.Stat(); err == nil {
			http.ServeContent(w, r, a.Filename, info.ModTime(), f)
			return
		}
	}
	resp, err := s.openMedia(r.Context(), a, r.Header.Get("Range"))
	if err != nil {
		writeProblem(w, http.StatusBadGateway, &Problem{Code: "expired", Message: "这个文件没有保存在本机，平台的地址也已失效。重新保存后再试。"})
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
