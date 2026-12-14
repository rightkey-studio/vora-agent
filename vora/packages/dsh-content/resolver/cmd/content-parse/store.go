package main

import (
	"bufio"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"sync"
)

var errStoreInUse = errors.New("解析记录目录正被另一个进程使用")

// store keeps the records as an append-only journal of put and delete events next to the saved media. Opening it
// takes an exclusive lock, replays the journal and rewrites it compacted, so the file only grows within one run.
type store struct {
	dir  string
	mu   sync.Mutex
	log  *os.File
	lock *os.File
}

type journalEvent struct {
	Put    *stored  `json:"put,omitempty"`
	Delete []string `json:"delete,omitempty"`
}

func openStore(dir string) (*store, []stored, error) {
	abs, err := filepath.Abs(dir)
	if err != nil {
		return nil, nil, err
	}
	if err = os.MkdirAll(filepath.Join(abs, "media"), 0o700); err != nil {
		return nil, nil, err
	}
	lock, err := os.OpenFile(filepath.Join(abs, "records.lock"), os.O_CREATE|os.O_RDWR, 0o600)
	if err != nil {
		return nil, nil, err
	}
	if err = lockFile(lock); err != nil {
		lock.Close()
		if errors.Is(err, errLockBusy) {
			return nil, nil, errStoreInUse
		}
		return nil, nil, fmt.Errorf("无法锁定解析记录目录：%w", err)
	}
	path := filepath.Join(abs, "records.jsonl")
	records, err := replay(path)
	if err != nil {
		_ = unlockFile(lock)
		lock.Close()
		return nil, nil, err
	}
	if err = rewrite(path, records); err != nil {
		_ = unlockFile(lock)
		lock.Close()
		return nil, nil, err
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o600)
	if err != nil {
		_ = unlockFile(lock)
		lock.Close()
		return nil, nil, err
	}
	return &store{dir: abs, log: f, lock: lock}, records, nil
}

// replay reads the journal in order; a line cut short by a crash is skipped and the rest still loads.
func replay(path string) ([]stored, error) {
	f, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	defer f.Close()
	byID := map[string]stored{}
	order := []string{}
	scanner := bufio.NewScanner(f)
	scanner.Buffer(make([]byte, 64<<10), 32<<20)
	malformed := 0
	for scanner.Scan() {
		var ev journalEvent
		if json.Unmarshal(scanner.Bytes(), &ev) != nil {
			malformed++
			continue
		}
		if ev.Put != nil && validID(ev.Put.ID) {
			if _, seen := byID[ev.Put.ID]; !seen {
				order = append(order, ev.Put.ID)
			}
			byID[ev.Put.ID] = *ev.Put
		}
		for _, id := range ev.Delete {
			delete(byID, id)
		}
	}
	if err = scanner.Err(); err != nil {
		return nil, err
	}
	if malformed > 0 {
		log.Printf("解析记录有 %d 行不完整，已跳过", malformed)
	}
	out := make([]stored, 0, len(byID))
	for _, id := range order {
		if rec, ok := byID[id]; ok {
			out = append(out, rec)
		}
	}
	return out, nil
}

func rewrite(path string, records []stored) error {
	tmp, err := os.CreateTemp(filepath.Dir(path), "records-*.jsonl")
	if err != nil {
		return err
	}
	name := tmp.Name()
	defer os.Remove(name)
	w := bufio.NewWriter(tmp)
	for i := range records {
		line, err := json.Marshal(journalEvent{Put: &records[i]})
		if err != nil {
			tmp.Close()
			return err
		}
		_, _ = w.Write(append(line, '\n'))
	}
	if err = w.Flush(); err != nil {
		tmp.Close()
		return err
	}
	if err = tmp.Sync(); err != nil {
		tmp.Close()
		return err
	}
	if err = tmp.Close(); err != nil {
		return err
	}
	return os.Rename(name, path)
}

func (s *store) append(ev journalEvent) error {
	line, err := json.Marshal(ev)
	if err != nil {
		return err
	}
	line = append(line, '\n')
	s.mu.Lock()
	defer s.mu.Unlock()
	n, err := s.log.Write(line)
	if err != nil {
		return err
	}
	if n != len(line) {
		return io.ErrShortWrite
	}
	return s.log.Sync()
}

func (s *store) put(rec stored) error { return s.append(journalEvent{Put: &rec}) }

func (s *store) remove(ids []string) error { return s.append(journalEvent{Delete: ids}) }

// A saved file is named after its source address, so the same file shared by two records is stored once.
func (s *store) mediaPath(a asset) string {
	sum := sha256.Sum256([]byte(a.URL))
	return filepath.Join(s.dir, "media", hex.EncodeToString(sum[:])+".media")
}

func (s *store) close() {
	_ = s.log.Close()
	_ = unlockFile(s.lock)
	_ = s.lock.Close()
}

func validID(id string) bool { b, err := hex.DecodeString(id); return err == nil && len(b) == 16 }
