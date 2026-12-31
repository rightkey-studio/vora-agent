package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"time"

	"vora-agent/content-resolver/internal/adapter"
)

const (
	readTimeout = 5 * time.Minute
	// A file whose bytes stop coming is given up, however long the whole of it takes.
	stallTimeout  = time.Minute
	maxFileBytes  = 2 << 30
	idleAttempts  = 2
	maxAttempts   = 20
	pendingPrefix = ".vora-"
	pendingSuffix = ".download"
)

// errDisk marks a failure of the download folder itself, which trying the platform again does not help.
var errDisk = errors.New("download folder is not writable")

// job is one download in flight: reading the link, then saving its files. restore is the finished download a fresh
// copy was asked of; stopping or failing goes back to it.
type job struct {
	cancel     context.CancelFunc
	restore    *stored
	got, total atomic.Int64
}

// Progress is how far the saving is: bytes of a video, or pictures of an album. Total is 0 until it is known.
type Progress struct {
	Got   int64  `json:"got"`
	Total int64  `json:"total"`
	Unit  string `json:"unit"`
}

// start begins a download of a record. Called with s.mu held, or before the service is shared.
func (s *service) start(rec *stored, restore *stored) error {
	before := *rec
	rec.State, rec.Problem = stateParsing, nil
	if err := s.store.put(*rec); err != nil {
		*rec = before
		return err
	}
	ctx, cancel := context.WithCancel(s.ctx)
	j := &job{cancel: cancel, restore: restore}
	s.jobs[rec.ID] = j
	id, input := rec.ID, rec.Source
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		defer cancel()
		content, err := s.read(ctx, input)
		if id, ok := s.settleRead(ctx, id, j, content, err); ok {
			s.save(ctx, id, j)
		}
	}()
	return nil
}

func acquire(ctx context.Context, slots chan struct{}) error {
	select {
	case slots <- struct{}{}:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (s *service) read(ctx context.Context, input adapter.Input) (adapter.ResolvedContent, error) {
	if err := acquire(ctx, s.readSlots); err != nil {
		return adapter.ResolvedContent{}, err
	}
	defer func() { <-s.readSlots }()
	ctx, cancel := context.WithTimeout(ctx, readTimeout)
	defer cancel()
	return s.resolve(ctx, input)
}

// settleRead takes in what was read. It names the record the files belong to, or reports that nothing is left to save.
func (s *service) settleRead(ctx context.Context, id string, j *job, content adapter.ResolvedContent, err error) (string, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	// A stopped or removed download has been settled by whoever stopped it; one the service leaves behind as it closes
	// is taken up when it opens again.
	if ctx.Err() != nil || s.jobs[id] != j {
		return "", false
	}
	rec := s.records[id]
	if err != nil {
		log.Printf("read %s %s: %v", rec.Platform, rec.Input, err)
		s.finish(rec, j, problemOf(rec.Platform, err))
		return "", false
	}
	var cookie func(string) string
	if s.tiktok != nil {
		cookie = s.tiktok.MediaCookie
	}
	rec.fill(content, s.mediaAllowed, cookie)
	rec.State = stateSaving
	// The same work reached through another link is one record: the earlier one takes the fresh reading.
	if other := s.twin(rec); other != nil {
		delete(s.jobs, id)
		delete(s.records, id)
		s.moved[id] = other.ID
		_ = s.store.remove([]string{id})
		if other.has(rec.Only) {
			other.UpdatedAt = time.Now()
			_ = s.store.put(*other)
			return "", false
		}
		kept, before := *rec, *other
		if len(rec.Only) == 0 {
			before.want(nil)
		}
		for _, picture := range rec.Only {
			before.want(&picture)
		}
		kept.Only = before.Only
		kept.ID, kept.CreatedAt, kept.UpdatedAt, kept.Source, kept.Files = other.ID, other.CreatedAt, time.Now(), other.Source, other.Files
		*other = kept
		s.jobs[other.ID] = j
		rec = other
	}
	_ = s.store.put(*rec)
	return rec.ID, true
}

func (s *service) twin(rec *stored) *stored {
	if rec.Content.ID == "" {
		return nil
	}
	for id, other := range s.records {
		if id == rec.ID || other.Platform != rec.Platform || other.Content == nil || other.Content.ID != rec.Content.ID {
			continue
		}
		if _, busy := s.jobs[id]; !busy {
			return other
		}
	}
	return nil
}

// save puts every file the record wants, and does not have yet, into the download folder.
func (s *service) save(ctx context.Context, id string, j *job) {
	if acquire(ctx, s.saveSlots) != nil {
		return
	}
	defer func() { <-s.saveSlots }()
	s.mu.Lock()
	if s.jobs[id] != j {
		s.mu.Unlock()
		return
	}
	rec := *s.records[id]
	s.mu.Unlock()

	wanted, cover := rec.wanted(), rec.cover()
	video := rec.Content.Kind == "video"
	expected := map[int]int64{}
	missing := func(picture []int) (left []int) {
		for _, i := range picture {
			if !exists(rec.Files[i]) {
				left = append(left, i)
			}
		}
		return left
	}
	tally := func() {
		var sum int64
		for _, size := range expected {
			if size <= 0 {
				sum = 0
				break
			}
			sum += size
		}
		j.total.Store(sum)
	}
	if video {
		for _, picture := range wanted {
			for _, i := range missing(picture) {
				expected[i] = rec.Media[i].Variants[rec.Media[i].Default].Size
			}
		}
		tally()
	} else {
		j.total.Store(int64(len(wanted)))
	}
	if cover >= 0 && rec.Media[cover].Role == "cover" {
		s.saveCover(ctx, &rec)
	}
	var disk bool
	for _, picture := range wanted {
		whole := true
		for _, i := range missing(picture) {
			a := rec.Assets[assetKey(i, rec.Media[i].Default)]
			var onSize, onBytes func(int64)
			if video {
				onSize = func(size int64) { expected[i] = size; tally() }
				onBytes = func(n int64) { j.got.Add(n) }
			}
			path, err := s.saveFile(ctx, a, onSize, onBytes)
			if err != nil {
				if ctx.Err() != nil {
					return
				}
				log.Printf("save %s: %v", a.Filename, err)
				whole, disk = false, disk || errors.Is(err, errDisk)
				continue
			}
			s.mu.Lock()
			current := s.records[id]
			// Stopped in the moment it arrived: the file is still this record's, unless that went back to an earlier copy.
			if current == nil || (s.jobs[id] != j && current.State != stateStopped) {
				s.mu.Unlock()
				return
			}
			current.keep(i, path)
			rec.Files = current.Files
			_ = s.store.put(*current)
			s.mu.Unlock()
		}
		if whole && !video {
			j.got.Add(1)
		}
	}
	s.saveCover(ctx, &rec)

	s.mu.Lock()
	defer s.mu.Unlock()
	if ctx.Err() != nil || s.jobs[id] != j {
		return
	}
	current := s.records[id]
	problem := current.saveProblem()
	if problem != nil && disk {
		problem = &Problem{Code: "storage", Message: "没能写进下载文件夹，检查磁盘空间后重试"}
	}
	s.finish(current, j, problem)
}

// finish settles a record whose job is over. Called with s.mu held.
func (s *service) finish(rec *stored, j *job, problem *Problem) {
	delete(s.jobs, rec.ID)
	if problem != nil && j.restore != nil {
		*rec = *j.restore
	}
	left, wanted := rec.missing(), len(rec.wanted())
	switch {
	case wanted > 0 && left == 0:
		rec.State = stateDone
	case left < wanted:
		rec.State = statePartial
	default:
		rec.State = stateFailed
	}
	rec.Problem, rec.UpdatedAt = problem, time.Now()
	_ = s.store.put(*rec)
}

// saveFile downloads one file under the platform's name for it and returns where it is. It never replaces a file.
func (s *service) saveFile(ctx context.Context, a asset, onSize, onBytes func(int64)) (string, error) {
	if err := os.MkdirAll(s.downloads, 0o755); err != nil {
		return "", errors.Join(errDisk, err)
	}
	arrived, err := s.receive(ctx, a, s.downloads, onSize, onBytes)
	if err != nil {
		return "", err
	}
	path, err := s.place(arrived, s.downloads, a.Filename)
	if err != nil {
		_ = os.Remove(arrived)
	}
	return path, err
}

// receive downloads a file into dir under a pending name. A connection that breaks is taken up again where it broke;
// attempts that bring nothing new are what gives up.
func (s *service) receive(ctx context.Context, a asset, dir string, onSize, onBytes func(int64)) (path string, err error) {
	tmp, err := os.CreateTemp(dir, pendingPrefix+"*"+pendingSuffix)
	if err != nil {
		return "", errors.Join(errDisk, err)
	}
	defer func() {
		_ = tmp.Close()
		if err != nil {
			_ = os.Remove(tmp.Name())
		}
	}()
	f := &fetch{file: tmp, onSize: onSize, onBytes: onBytes}
	for attempt, idle := 0, 0; attempt < maxAttempts && idle+f.restarts < idleAttempts; attempt++ {
		before := f.got
		if err = s.fetchFile(ctx, a, f); err == nil || errors.Is(err, errDisk) || ctx.Err() != nil {
			break
		}
		if f.got > before {
			idle = 0
		} else {
			idle++
		}
	}
	if err != nil {
		f.count(-f.got)
		return "", err
	}
	if err = errors.Join(tmp.Sync(), tmp.Close()); err != nil {
		return "", errors.Join(errDisk, err)
	}
	return tmp.Name(), nil
}

// fetch is one file on its way: what has arrived, and the whole size once a response told it.
type fetch struct {
	file            *os.File
	got, size       int64
	restarts        int
	onSize, onBytes func(int64)
}

func (f *fetch) count(n int64) {
	f.got += n
	if f.onBytes != nil {
		f.onBytes(n)
	}
}

// restart drops what arrived, for a source that does not go on from there.
func (f *fetch) restart() error {
	f.count(-f.got)
	f.size = 0
	f.restarts++
	if _, err := f.file.Seek(0, io.SeekStart); err != nil {
		return errors.Join(errDisk, err)
	}
	if err := f.file.Truncate(0); err != nil {
		return errors.Join(errDisk, err)
	}
	return nil
}

func (s *service) fetchFile(ctx context.Context, a asset, f *fetch) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	stalled := time.AfterFunc(stallTimeout, cancel)
	defer stalled.Stop()
	from := ""
	if f.got > 0 {
		from = fmt.Sprintf("bytes=%d-", f.got)
	}
	resp, err := s.openMedia(ctx, a, from)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if from != "" && !continues(resp, f) {
		if err := f.restart(); err != nil {
			return err
		}
		if resp.StatusCode == http.StatusPartialContent {
			return errors.New("media source answered another range")
		}
	}
	if f.got == 0 && resp.ContentLength > 0 {
		f.size = resp.ContentLength
		if f.onSize != nil {
			f.onSize(f.size)
		}
	}
	_, err = io.Copy(io.MultiWriter(diskWriter{f.file}, countWriter(func(n int64) {
		stalled.Reset(stallTimeout)
		f.count(n)
	})), io.LimitReader(resp.Body, maxFileBytes+1-f.got))
	switch {
	case err != nil:
		return err
	case f.got == 0 || f.got > maxFileBytes:
		return errors.New("media is empty or larger than 2 GB")
	case f.size > 0 && f.got != f.size:
		return errors.New("media download incomplete")
	}
	return nil
}

// continues reports whether a response goes on with the same file exactly where it broke.
func continues(resp *http.Response, f *fetch) bool {
	return resp.StatusCode == http.StatusPartialContent && f.size > 0 &&
		resp.Header.Get("Content-Range") == fmt.Sprintf("bytes %d-%d/%d", f.got, f.size-1, f.size)
}

// place gives a finished file its name; one that is taken gets a number behind it.
func (s *service) place(from, dir, name string) (string, error) {
	s.naming.Lock()
	defer s.naming.Unlock()
	ext := filepath.Ext(name)
	stem := strings.TrimSuffix(name, ext)
	if runes := []rune(stem); len(runes) > 110 {
		stem = strings.TrimRight(string(runes[:110]), " .")
	}
	for n := 0; n < 10000; n++ {
		target := filepath.Join(dir, stem+ext)
		if n > 0 {
			target = filepath.Join(dir, fmt.Sprintf("%s (%d)%s", stem, n, ext))
		}
		if _, err := os.Lstat(target); err == nil {
			continue
		} else if !errors.Is(err, os.ErrNotExist) {
			return "", errors.Join(errDisk, err)
		}
		if err := os.Rename(from, target); err != nil {
			return "", errors.Join(errDisk, err)
		}
		// Written for this service alone until now; in the person's folder it is a file like any other.
		_ = os.Chmod(target, 0o644)
		return target, nil
	}
	return "", errDisk
}

// saveCover keeps the picture a record is shown with. It stays when the person moves the files away.
func (s *service) saveCover(ctx context.Context, rec *stored) {
	target, i := s.store.coverPath(rec.ID), rec.cover()
	if i < 0 || exists(target) || ctx.Err() != nil {
		return
	}
	if own := rec.Files[i]; exists(own) {
		if copyFile(own, target) == nil {
			return
		}
	}
	arrived, err := s.receive(ctx, rec.Assets[assetKey(i, rec.Media[i].Default)], filepath.Dir(target), nil, nil)
	if err == nil {
		if err = os.Rename(arrived, target); err != nil {
			_ = os.Remove(arrived)
		}
	}
	if err != nil && ctx.Err() == nil {
		log.Printf("cover %s: %v", rec.Input, err)
	}
}

func copyFile(from, to string) error {
	in, err := os.Open(from)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.OpenFile(to+pendingSuffix, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	defer os.Remove(out.Name())
	_, err = io.Copy(out, in)
	if err = errors.Join(err, out.Close()); err != nil {
		return err
	}
	return os.Rename(out.Name(), to)
}

// sweep removes what a killed run left half written. A day is longer than any download another run still has open.
func sweep(dir string) {
	found, _ := filepath.Glob(filepath.Join(dir, pendingPrefix+"*"+pendingSuffix))
	for _, path := range found {
		if info, err := os.Lstat(path); err == nil && info.Mode().IsRegular() && time.Since(info.ModTime()) > 24*time.Hour {
			_ = os.Remove(path)
		}
	}
}

// A path that cannot be looked at counts as there: only a file known to be gone is downloaded again.
func exists(path string) bool {
	if path == "" {
		return false
	}
	_, err := os.Stat(path)
	return !errors.Is(err, os.ErrNotExist)
}

type countWriter func(int64)

func (count countWriter) Write(p []byte) (int, error) { count(int64(len(p))); return len(p), nil }

type diskWriter struct{ file *os.File }

func (w diskWriter) Write(p []byte) (int, error) {
	n, err := w.file.Write(p)
	if err != nil {
		err = errors.Join(errDisk, err)
	}
	return n, err
}
