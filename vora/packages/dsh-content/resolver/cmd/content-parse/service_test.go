package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"vora-agent/content-resolver/internal/adapter"
	"vora-agent/content-resolver/internal/adapter/tiktok"
)

// fakeResolver answers per link; a link listed in block waits until its context ends.
type fakeResolver struct {
	mu      sync.Mutex
	results map[string]adapter.ResolvedContent
	errs    map[string]error
	block   map[string]bool
	calls   map[string]int
}

func (f *fakeResolver) Resolve(ctx context.Context, in adapter.Input) (adapter.ResolvedContent, error) {
	f.mu.Lock()
	f.calls[in.URL]++
	block, err, result := f.block[in.URL], f.errs[in.URL], f.results[in.URL]
	f.mu.Unlock()
	if block {
		<-ctx.Done()
		return adapter.ResolvedContent{}, ctx.Err()
	}
	return result, err
}

func newFixture(t *testing.T) (*service, *fakeResolver, *httptest.Server) {
	t.Helper()
	files := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/expired.jpg") {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "image/jpeg")
		_, _ = w.Write([]byte("jpeg:" + r.URL.Path))
	}))
	t.Cleanup(files.Close)
	fake := &fakeResolver{results: map[string]adapter.ResolvedContent{}, errs: map[string]error{}, block: map[string]bool{}, calls: map[string]int{}}
	e := engine{http: files.Client(), mediaAllowed: func(string) bool { return true }, resolvers: map[adapter.Platform]adapter.ContentResolver{
		adapter.PlatformBilibili: fake, adapter.PlatformXiaohongshu: fake, tiktok.Platform: fake}}
	svc, err := openService(t.TempDir(), e)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(svc.close)
	return svc, fake, files
}

func work(id string, files string, names ...string) adapter.ResolvedContent {
	c := adapter.ResolvedContent{Platform: adapter.PlatformBilibili, PlatformContentID: id, CanonicalURL: "https://www.bilibili.com/video/" + id, ContentKind: adapter.ContentKindImageNote, Title: "标题 " + id}
	for _, name := range names {
		c.Media = append(c.Media, adapter.ContentMedia{MediaType: adapter.MediaTypeImage, URLVariants: []adapter.MediaURLVariant{{URL: files + "/" + name, MimeType: "image/jpeg"}}})
	}
	return c
}

func waitFor(t *testing.T, svc *service, done func([]Record) bool) []Record {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		records, _ := svc.list()
		if done(records) {
			return records
		}
		time.Sleep(10 * time.Millisecond)
	}
	records, _ := svc.list()
	t.Fatalf("condition not reached: %+v", records)
	return nil
}

func settled(records []Record) bool {
	for _, r := range records {
		if r.State == stateParsing || r.State == stateSaving {
			return false
		}
	}
	return true
}

const linkA, linkB = "https://www.bilibili.com/video/BV1aa411c7aa", "https://www.bilibili.com/video/BV1bb411c7bb"

func TestSubmitReadsEachLinkAndSavesDefaultFiles(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.results[linkA] = work("A", files.URL, "a1.jpg", "a2.jpg")
	fake.results[linkB] = work("B", files.URL, "b1.jpg")
	created, existing, problem := svc.submit("看看 " + linkA + " 还有 " + linkB)
	if problem != nil || len(created) != 2 || len(existing) != 0 {
		t.Fatalf("submit = %v %v %v", created, existing, problem)
	}
	if created[0].State != stateParsing || created[0].CreatedAt.Before(created[1].CreatedAt) {
		t.Fatalf("new records keep pasted order at the top: %+v", created)
	}
	records := waitFor(t, svc, settled)
	for _, r := range records {
		if r.State != stateDone || r.Content == nil {
			t.Fatalf("record not done: %+v", r)
		}
		for _, m := range r.Media {
			if !m.Saved {
				t.Fatalf("media not saved: %+v", r)
			}
		}
	}
	again, existing, _ := svc.submit(linkA)
	if len(again) != 0 || len(existing) != 1 || fake.calls[linkA] != 1 {
		t.Fatalf("a known link is named, not read again: %v %v calls=%d", again, existing, fake.calls[linkA])
	}
}

func TestPartialSaveAndRereadRenewsAddresses(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.results[linkA] = work("A", files.URL, "a1.jpg", "expired.jpg")
	svc.submit(linkA)
	records := waitFor(t, svc, settled)
	if records[0].State != statePartial || records[0].Problem == nil || records[0].Problem.Code != "unsaved" {
		t.Fatalf("an unsaved file makes the record partial: %+v", records[0])
	}
	fake.results[linkA] = work("A", files.URL, "a1.jpg", "fresh.jpg")
	if _, problem := svc.reread(records[0].ID); problem != nil {
		t.Fatal(problem)
	}
	records = waitFor(t, svc, func(r []Record) bool { return settled(r) && r[0].State == stateDone })
	if records[0].Problem != nil || !records[0].Media[1].Saved {
		t.Fatalf("re-read saves the fresh file: %+v", records[0])
	}
}

func TestFailureIsSaidInWordsAndAFailedRereadKeepsTheResult(t *testing.T) {
	svc, fake, files := newFixture(t)
	const tiktokLink = "https://www.tiktok.com/@someone/video/7312345678901234567"
	fake.errs[tiktokLink] = tiktok.ErrAgeRestricted
	svc.submit(tiktokLink)
	records := waitFor(t, svc, settled)
	if records[0].State != stateFailed || records[0].Problem.Code != "tiktok-login" || strings.Contains(records[0].Problem.Message, "tiktok:") {
		t.Fatalf("age restriction asks for a TikTok sign-in: %+v", records[0].Problem)
	}

	fake.results[linkA] = work("A", files.URL, "a1.jpg")
	svc.submit(linkA)
	records = waitFor(t, svc, func(r []Record) bool { return settled(r) && len(r) == 2 })
	id := records[0].ID
	fake.errs[linkA] = errors.New("bilibili: api request failed")
	svc.reread(id)
	records = waitFor(t, svc, func(r []Record) bool { return settled(r) && r[0].Problem != nil })
	if records[0].State != stateDone || records[0].Content == nil || records[0].Problem.Code != "network" {
		t.Fatalf("a failed re-read keeps the earlier result: %+v", records[0])
	}
}

func TestStopRemovesANewLinkAndRestoresAReread(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.block[linkA] = true
	created, _, _ := svc.submit(linkA)
	if !svc.stop(created[0].ID) {
		t.Fatal("stop found no reading")
	}
	if records, _ := svc.list(); len(records) != 0 {
		t.Fatalf("a stopped new link leaves no record: %+v", records)
	}

	fake.block[linkA] = false
	fake.results[linkA] = work("A", files.URL, "a1.jpg")
	created, _, _ = svc.submit(linkA)
	waitFor(t, svc, settled)
	fake.block[linkA] = true
	svc.reread(created[0].ID)
	svc.stop(created[0].ID)
	records, _ := svc.list()
	if records[0].State != stateDone || records[0].Content == nil {
		t.Fatalf("a stopped re-read returns to its result: %+v", records[0])
	}
}

func TestSameWorkThroughTwoLinksIsOneRecord(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.results[linkA] = work("same", files.URL, "a1.jpg")
	first, _, _ := svc.submit(linkA)
	waitFor(t, svc, settled)
	fake.results[linkB] = work("same", files.URL, "a1.jpg")
	second, _, _ := svc.submit(linkB)
	records := waitFor(t, svc, func(r []Record) bool { return settled(r) && len(r) == 1 })
	_, moved := svc.list()
	if records[0].ID != first[0].ID || moved[second[0].ID] != first[0].ID {
		t.Fatalf("the second link points at the first record: %+v %v", records, moved)
	}
}

func TestDeleteRemovesFilesNoOtherRecordUses(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.results[linkA] = work("A", files.URL, "shared.jpg", "own.jpg")
	fake.results[linkB] = work("B", files.URL, "shared.jpg")
	svc.submit(linkA + " " + linkB)
	records := waitFor(t, svc, settled)
	var a *stored
	for _, rec := range svc.records {
		if rec.Content.ID == "A" {
			a = rec
		}
	}
	shared, own := svc.store.mediaPath(a.Assets["0/0"]), svc.store.mediaPath(a.Assets["1/0"])
	if err := svc.remove([]string{a.ID}); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(own); !os.IsNotExist(err) {
		t.Fatal("the record's own file is removed")
	}
	if _, err := os.Stat(shared); err != nil {
		t.Fatal("a file another record uses stays")
	}
	if left, _ := svc.list(); len(left) != len(records)-1 {
		t.Fatalf("one record left: %+v", left)
	}
}

func TestJournalSurvivesRestart(t *testing.T) {
	dir := t.TempDir()
	fake := &fakeResolver{results: map[string]adapter.ResolvedContent{}, errs: map[string]error{}, block: map[string]bool{linkA: true}, calls: map[string]int{}}
	e := engine{http: http.DefaultClient, mediaAllowed: func(string) bool { return true }, resolvers: map[adapter.Platform]adapter.ContentResolver{adapter.PlatformBilibili: fake}}
	svc, err := openService(dir, e)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := openService(dir, e); !errors.Is(err, errStoreInUse) {
		t.Fatalf("a second service on the same directory is refused: %v", err)
	}
	created, _, _ := svc.submit(linkA + " " + linkB)
	svc.remove([]string{created[1].ID})
	svc.close()
	svc, err = openService(dir, e)
	if err != nil {
		t.Fatal(err)
	}
	defer svc.close()
	records, _ := svc.list()
	if len(records) != 1 || records[0].State != stateFailed || records[0].Problem.Code != "interrupted" {
		t.Fatalf("an interrupted reading reloads as failed, the deleted one stays gone: %+v", records)
	}
}

func TestGuardAndMediaServing(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.results[linkA] = work("A", files.URL, "a1.jpg")
	created, _, _ := svc.submit(linkA)
	waitFor(t, svc, settled)
	handler := guard(strings.Repeat("k", 32), svc.handler())
	request := func(token, path string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodGet, "http://127.0.0.1:1"+path, nil)
		if token != "" {
			r.Header.Set("Authorization", "Bearer "+token)
		}
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w
	}
	if request("", "/records").Code != http.StatusForbidden || request("wrong", "/records").Code != http.StatusForbidden {
		t.Fatal("requests without this run's token are refused")
	}
	ok := request(strings.Repeat("k", 32), "/media/"+created[0].ID+"/0/0")
	if ok.Code != http.StatusOK || !strings.HasPrefix(ok.Body.String(), "jpeg:") {
		t.Fatalf("saved media is served: %d %s", ok.Code, ok.Body.String())
	}
	if request(strings.Repeat("k", 32), "/media/"+created[0].ID+"/9/0").Code != http.StatusNotFound {
		t.Fatal("an unknown file is not found")
	}
	body := request(strings.Repeat("k", 32), "/records").Body.Bytes()
	if strings.Contains(string(body), files.URL) {
		t.Fatal("source addresses never leave the service")
	}
	var list struct{ Records []Record }
	if json.Unmarshal(body, &list) != nil || len(list.Records) != 1 {
		t.Fatalf("records list: %s", body)
	}
}

func TestSubmitRefusesTextWithoutLinksOrTooManyLinks(t *testing.T) {
	svc, _, _ := newFixture(t)
	if _, _, p := svc.submit("今天天气不错"); p == nil || p.Code != "no-link" {
		t.Fatalf("no link: %+v", p)
	}
	many := strings.Repeat(linkA+"?p=1 ", 1)
	for i := 0; i < maxLinks+1; i++ {
		many += " https://b23.tv/x" + strings.Repeat("a", i+1)
	}
	if _, _, p := svc.submit(many); p == nil || p.Code != "too-many-links" {
		t.Fatalf("too many: %+v", p)
	}
}

func TestExtractKeepsPasteOrder(t *testing.T) {
	text := "先看 https://www.bilibili.com/video/BV1GJ411x7h7 再看 https://v.douyin.com/abcdefg/ 最后 https://www.tiktok.com/@a/video/7300000000000000000 和 http://xhslink.com/a/abcdefg"
	got := []string{}
	for _, input := range extract(text) {
		got = append(got, string(input.Platform))
	}
	want := []string{"bilibili", "douyin", "tiktok", "xiaohongshu"}
	if strings.Join(got, ",") != strings.Join(want, ",") {
		t.Fatalf("platform order = %v, want %v", got, want)
	}
}
