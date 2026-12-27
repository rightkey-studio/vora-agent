package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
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

// gives sets what a link answers from now on.
func (f *fakeResolver) gives(link string, result adapter.ResolvedContent, err error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.results[link], f.errs[link], f.block[link] = result, err, false
}

func newFixture(t *testing.T) (*service, *fakeResolver, *httptest.Server) {
	t.Helper()
	files := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/expired.jpg") {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		// Half of it arrives; the rest never does.
		if strings.HasSuffix(r.URL.Path, "/slow.mp4") {
			w.Header().Set("Content-Type", "video/mp4")
			w.Header().Set("Content-Length", "10")
			_, _ = w.Write([]byte("01234"))
			w.(http.Flusher).Flush()
			<-r.Context().Done()
			return
		}
		w.Header().Set("Content-Type", "image/jpeg")
		_, _ = w.Write([]byte("jpeg:" + r.URL.Path))
	}))
	t.Cleanup(files.Close)
	fake := &fakeResolver{results: map[string]adapter.ResolvedContent{}, errs: map[string]error{}, block: map[string]bool{}, calls: map[string]int{}}
	e := engine{http: files.Client(), mediaAllowed: func(string) bool { return true }, resolvers: map[adapter.Platform]adapter.ContentResolver{
		adapter.PlatformBilibili: fake, adapter.PlatformXiaohongshu: fake, tiktok.Platform: fake}}
	svc, err := openService(t.TempDir(), filepath.Join(t.TempDir(), "Vora"), e)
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

// names lists the download folder.
func names(t *testing.T, svc *service) []string {
	t.Helper()
	entries, err := os.ReadDir(svc.downloads)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		t.Fatal(err)
	}
	out := []string{}
	for _, entry := range entries {
		out = append(out, entry.Name())
	}
	return out
}

func video(id string, files string, name string) adapter.ResolvedContent {
	return adapter.ResolvedContent{Platform: adapter.PlatformBilibili, PlatformContentID: id, ContentKind: adapter.ContentKindVideo, Title: "视频 " + id, Media: []adapter.ContentMedia{
		{MediaType: adapter.MediaTypeVideo, URLVariants: []adapter.MediaURLVariant{
			{URL: files + "/" + name, MimeType: "video/mp4", Quality: "1080p", Filename: id + ".mp4"},
			{URL: files + "/small.mp4", MimeType: "video/mp4", Quality: "720p", Filename: id + "_720p.mp4"}}},
		{MediaType: adapter.MediaTypeImage, Role: adapter.MediaRoleCover, URLVariants: []adapter.MediaURLVariant{{URL: files + "/cover.jpg", MimeType: "image/jpeg", Filename: "cover.jpg"}}},
	}}
}

func TestSubmitPutsEveryFileIntoTheDownloadFolder(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.gives(linkA, work("A", files.URL, "a1.jpg", "a2.jpg"), nil)
	fake.gives(linkB, video("B", files.URL, "b.mp4"), nil)
	created, existing, problem := svc.submit("看看 "+linkA+" 还有 "+linkB, nil)
	if problem != nil || len(created) != 2 || len(existing) != 0 {
		t.Fatalf("submit = %v %v %v", created, existing, problem)
	}
	if created[0].State != stateParsing || !created[0].UpdatedAt.After(created[1].UpdatedAt) {
		t.Fatalf("new records keep pasted order at the top: %+v", created)
	}
	for _, r := range waitFor(t, svc, settled) {
		if r.State != stateDone || r.Content == nil || r.Gone || r.Progress != nil {
			t.Fatalf("record not done: %+v", r)
		}
	}
	// A video's cover is only what its record is shown with.
	if got := strings.Join(names(t, svc), " "); got != "A_01.jpg A_02.jpg B.mp4" {
		t.Fatalf("download folder: %s", got)
	}
	if _, err := os.Stat(svc.store.coverPath(created[1].ID)); err != nil {
		t.Fatal("the cover is kept beside the record")
	}
	again, existing, _ := svc.submit(linkA, nil)
	if len(again) != 0 || len(existing) != 1 || fake.calls[linkA] != 1 {
		t.Fatalf("a downloaded link is named, not read again: %v %v calls=%d", again, existing, fake.calls[linkA])
	}
}

func TestAMissingPictureIsSaidAndOnlyItIsDownloadedAgain(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.gives(linkA, work("A", files.URL, "a1.jpg", "expired.jpg"), nil)
	svc.submit(linkA, nil)
	record := waitFor(t, svc, settled)[0]
	if record.State != statePartial || record.Problem == nil || record.Problem.Message != "1 张下载失败" {
		t.Fatalf("a missing picture makes the record partial: %+v", record)
	}
	fake.gives(linkA, work("A", files.URL, "a1.jpg", "fresh.jpg"), nil)
	if _, problem := svc.restart(record.ID, again{}); problem != nil {
		t.Fatal(problem)
	}
	record = waitFor(t, svc, settled)[0]
	if record.State != stateDone || record.Problem != nil {
		t.Fatalf("the retry fills it in: %+v", record)
	}
	if got := strings.Join(names(t, svc), " "); got != "A_01.jpg A_02.jpg" {
		t.Fatalf("what was there is not downloaded twice: %s", got)
	}
}

func TestAgainMakesACopyAndFillsInWhatWasMovedAway(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.gives(linkA, work("A", files.URL, "a1.jpg", "a2.jpg"), nil)
	created, _, _ := svc.submit(linkA, nil)
	id := created[0].ID
	waitFor(t, svc, settled)
	svc.restart(id, again{})
	waitFor(t, svc, settled)
	if got := strings.Join(names(t, svc), " "); got != "A_01 (1).jpg A_01.jpg A_02 (1).jpg A_02.jpg" {
		t.Fatalf("a second download never replaces a file: %s", got)
	}
	paths, _ := svc.files(id)
	if len(paths) != 2 || filepath.Base(paths[0]) != "A_01 (1).jpg" {
		t.Fatalf("the record points at the latest copy: %v", paths)
	}
	for _, path := range paths {
		_ = os.Remove(path)
	}
	if records, _ := svc.list(); !records[0].Gone || records[0].State != stateDone {
		t.Fatalf("moved files are noticed: %+v", records[0])
	}
	created, existing, _ := svc.submit(linkA, nil)
	if len(created) != 1 || len(existing) != 0 || created[0].ID != id {
		t.Fatalf("pasting its link downloads it again: %v %v", created, existing)
	}
	if record := waitFor(t, svc, settled)[0]; record.Gone || record.State != stateDone {
		t.Fatalf("and it is there: %+v", record)
	}
}

func TestOnePictureThenTheRest(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.gives(linkA, work("A", files.URL, "a1.jpg", "a2.jpg", "a3.jpg"), nil)
	one, two := 1, 2
	created, _, _ := svc.submit(linkA, &one)
	id := created[0].ID
	record := waitFor(t, svc, settled)[0]
	if got := strings.Join(names(t, svc), " "); got != "A_02.jpg" || record.State != stateDone || len(record.Only) != 1 {
		t.Fatalf("one picture: %s %+v", got, record)
	}
	svc.restart(id, again{Only: &two})
	if record = waitFor(t, svc, settled)[0]; len(record.Only) != 2 {
		t.Fatalf("a second one: %+v", record)
	}
	svc.restart(id, again{All: true})
	record = waitFor(t, svc, settled)[0]
	if got := strings.Join(names(t, svc), " "); got != "A_01.jpg A_02.jpg A_03.jpg" || len(record.Only) != 0 {
		t.Fatalf("the rest, each once: %s %+v", got, record)
	}
}

func TestAnotherVersionIsRemembered(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.gives(linkB, video("B", files.URL, "b.mp4"), nil)
	created, _, _ := svc.submit(linkB, nil)
	waitFor(t, svc, settled)
	small := 1
	if _, problem := svc.restart(created[0].ID, again{Variant: &small}); problem != nil {
		t.Fatal(problem)
	}
	record := waitFor(t, svc, settled)[0]
	if record.Media[0].Default != 1 || strings.Join(names(t, svc), " ") != "B.mp4 B_720p.mp4" {
		t.Fatalf("the chosen version: %+v %v", record, names(t, svc))
	}
	outside := 9
	if _, problem := svc.restart(record.ID, again{Variant: &outside}); problem == nil {
		t.Fatal("an unknown version is refused")
	}
}

func TestFailureIsSaidInWordsAndAFailedCopyKeepsTheFirst(t *testing.T) {
	svc, fake, files := newFixture(t)
	const tiktokLink = "https://www.tiktok.com/@someone/video/7312345678901234567"
	fake.gives(tiktokLink, adapter.ResolvedContent{}, tiktok.ErrAgeRestricted)
	svc.submit(tiktokLink, nil)
	records := waitFor(t, svc, settled)
	if records[0].State != stateFailed || records[0].Problem.Code != "tiktok-login" || strings.Contains(records[0].Problem.Message, "tiktok:") {
		t.Fatalf("age restriction asks for a TikTok sign-in: %+v", records[0].Problem)
	}

	fake.gives(linkA, work("A", files.URL, "a1.jpg"), nil)
	created, _, _ := svc.submit(linkA, nil)
	waitFor(t, svc, settled)
	fake.gives(linkA, adapter.ResolvedContent{}, errors.New("bilibili: api request failed"))
	svc.restart(created[0].ID, again{})
	record := waitFor(t, svc, settled)[0]
	if record.State != stateDone || record.Gone || record.Problem == nil || record.Problem.Code != "network" {
		t.Fatalf("the first download is still there: %+v", record)
	}
}

func TestStopWorksWhileReadingAndWhileSaving(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.block[linkA] = true
	created, _, _ := svc.submit(linkA, nil)
	if !svc.stop(created[0].ID) || svc.stop(created[0].ID) {
		t.Fatal("a download is stopped once")
	}
	if records, _ := svc.list(); records[0].State != stateStopped {
		t.Fatalf("a stopped download stays on the list: %+v", records)
	}

	fake.gives(linkB, video("B", files.URL, "slow.mp4"), nil)
	created, _, _ = svc.submit(linkB, nil)
	record := waitFor(t, svc, func(r []Record) bool { return r[0].Progress != nil && r[0].Progress.Got > 0 })[0]
	if *record.Progress != (Progress{Got: 5, Total: 10, Unit: "bytes"}) {
		t.Fatalf("progress = %+v", record.Progress)
	}
	svc.stop(created[0].ID)
	svc.wg.Wait()
	if records, _ := svc.list(); records[0].State != stateStopped || len(names(t, svc)) != 0 {
		t.Fatalf("nothing half written is left: %+v %v", records[0], names(t, svc))
	}

	// Stopping a second copy goes back to the first.
	fake.gives(linkB, video("B", files.URL, "b.mp4"), nil)
	svc.restart(created[0].ID, again{})
	waitFor(t, svc, settled)
	fake.gives(linkB, video("B", files.URL, "slow.mp4"), nil)
	svc.restart(created[0].ID, again{})
	waitFor(t, svc, func(r []Record) bool { return r[0].Progress != nil && r[0].Progress.Got > 0 })
	svc.stop(created[0].ID)
	if records, _ := svc.list(); records[0].State != stateDone || records[0].Gone {
		t.Fatalf("the finished download is back: %+v", records[0])
	}
}

// brokenSource sends at most part bytes per connection. It goes on from a range only when resumes is set.
func brokenSource(t *testing.T, body string, part int, resumes bool) (*httptest.Server, func() []string) {
	t.Helper()
	var mu sync.Mutex
	asked := []string{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		asked = append(asked, r.Header.Get("Range"))
		mu.Unlock()
		from := 0
		w.Header().Set("Content-Type", "video/mp4")
		if _, err := fmt.Sscanf(r.Header.Get("Range"), "bytes=%d-", &from); err == nil && resumes {
			w.Header().Set("Content-Range", fmt.Sprintf("bytes %d-%d/%d", from, len(body)-1, len(body)))
			w.Header().Set("Content-Length", fmt.Sprint(len(body)-from))
			w.WriteHeader(http.StatusPartialContent)
		} else {
			from = 0
			w.Header().Set("Content-Length", fmt.Sprint(len(body)))
		}
		_, _ = w.Write([]byte(body[from:min(from+part, len(body))]))
	}))
	t.Cleanup(server.Close)
	return server, func() []string { mu.Lock(); defer mu.Unlock(); return slices.Clone(asked) }
}

func TestABrokenConnectionGoesOnWhereItBroke(t *testing.T) {
	svc, _, _ := newFixture(t)
	source, asked := brokenSource(t, "0123456789", 3, true)
	var got int64
	path, err := svc.saveFile(context.Background(), asset{URL: source.URL, Filename: "a.mp4"}, nil, func(n int64) {
		if n < 0 {
			t.Errorf("progress went back by %d", -n)
		}
		got += n
	})
	if err != nil {
		t.Fatal(err)
	}
	if data, _ := os.ReadFile(path); string(data) != "0123456789" || got != 10 {
		t.Fatalf("file = %q, progress = %d", data, got)
	}
	if want := []string{"", "bytes=3-", "bytes=6-", "bytes=9-"}; !slices.Equal(asked(), want) {
		t.Fatalf("ranges = %q, want %q", asked(), want)
	}
}

func TestASourceThatCannotGoOnIsGivenUp(t *testing.T) {
	svc, _, _ := newFixture(t)
	source, asked := brokenSource(t, "0123456789", 3, false)
	var got int64
	if path, err := svc.saveFile(context.Background(), asset{URL: source.URL, Filename: "a.mp4"}, nil, func(n int64) { got += n }); err == nil {
		t.Fatalf("saved a broken file to %s", path)
	}
	if n := len(asked()); n > 3 {
		t.Fatalf("asked %d times", n)
	}
	if got != 0 || len(names(t, svc)) != 0 {
		t.Fatalf("left progress %d and files %v", got, names(t, svc))
	}
}

func TestSameWorkThroughTwoLinksIsOneRecord(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.gives(linkA, work("same", files.URL, "a1.jpg", "a2.jpg"), nil)
	fake.gives(linkB, work("same", files.URL, "a1.jpg", "a2.jpg"), nil)
	zero := 0
	first, _, _ := svc.submit(linkA, &zero)
	waitFor(t, svc, settled)
	second, _, _ := svc.submit(linkB, nil)
	records := waitFor(t, svc, func(r []Record) bool { return settled(r) && len(r) == 1 })
	_, moved := svc.list()
	if records[0].ID != first[0].ID || moved[second[0].ID] != first[0].ID || len(records[0].Only) != 0 {
		t.Fatalf("the second link points at the first record: %+v %v", records, moved)
	}
	svc.remove([]string{first[0].ID})
	svc.submit(linkA, nil)
	waitFor(t, svc, settled)
	svc.submit(linkB, nil)
	waitFor(t, svc, func(r []Record) bool { return settled(r) && len(r) == 1 })
	if got := len(names(t, svc)); got != 4 {
		t.Fatalf("a work that is there is not saved once more: %v", names(t, svc))
	}
}

func TestRemovingARecordLeavesItsFiles(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.gives(linkA, work("A", files.URL, "a1.jpg"), nil)
	created, _, _ := svc.submit(linkA, nil)
	waitFor(t, svc, settled)
	if err := svc.remove([]string{created[0].ID}); err != nil {
		t.Fatal(err)
	}
	if left, _ := svc.list(); len(left) != 0 || len(names(t, svc)) != 1 {
		t.Fatalf("left: %v %v", left, names(t, svc))
	}
	if _, err := os.Stat(svc.store.coverPath(created[0].ID)); !os.IsNotExist(err) {
		t.Fatal("the cover goes with the record")
	}
}

func TestJournalSurvivesRestart(t *testing.T) {
	dir, downloads := t.TempDir(), t.TempDir()
	fake := &fakeResolver{results: map[string]adapter.ResolvedContent{}, errs: map[string]error{}, block: map[string]bool{linkA: true}, calls: map[string]int{}}
	e := engine{http: http.DefaultClient, mediaAllowed: func(string) bool { return true }, resolvers: map[adapter.Platform]adapter.ContentResolver{adapter.PlatformBilibili: fake}}
	svc, err := openService(dir, downloads, e)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := openService(dir, downloads, e); !errors.Is(err, errStoreInUse) {
		t.Fatalf("a second service on the same directory is refused: %v", err)
	}
	created, _, _ := svc.submit(linkA+" "+linkB, nil)
	svc.remove([]string{created[1].ID})
	svc.close()
	// A record of an earlier version, whose files went to a private store.
	line := `{"put":{"id":"` + strings.Repeat("a", 32) + `","platform":"bilibili","state":"done","media":[{"type":"image","role":"primary","saved":true,"variants":[{}]}],"source":{}}}` + "\n"
	journal, err := os.OpenFile(filepath.Join(dir, "records.jsonl"), os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = journal.WriteString(line); err != nil {
		t.Fatal(err)
	}
	journal.Close()
	fake.mu.Lock()
	reads := fake.calls[linkA]
	fake.mu.Unlock()
	svc, err = openService(dir, downloads, e)
	if err != nil {
		t.Fatal(err)
	}
	defer svc.close()
	records, _ := svc.list()
	if len(records) != 2 || records[0].State != stateParsing || records[1].State != stateStopped {
		t.Fatalf("an interrupted download goes on, the removed one stays gone: %+v", records)
	}
	deadline := time.Now().Add(5 * time.Second)
	for {
		fake.mu.Lock()
		now := fake.calls[linkA]
		fake.mu.Unlock()
		if now > reads {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("its link is read again")
		}
		time.Sleep(10 * time.Millisecond)
	}
}

func TestAFullDownloadFolderIsSaid(t *testing.T) {
	svc, fake, files := newFixture(t)
	// A file stands where the folder should be.
	if err := os.WriteFile(svc.downloads, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	fake.gives(linkA, work("A", files.URL, "a1.jpg"), nil)
	svc.submit(linkA, nil)
	if record := waitFor(t, svc, settled)[0]; record.State != stateFailed || record.Problem.Code != "storage" {
		t.Fatalf("the disk is named, not the platform: %+v", record)
	}
}

func TestGuardAndMediaServing(t *testing.T) {
	svc, fake, files := newFixture(t)
	fake.gives(linkA, work("A", files.URL, "a1.jpg"), nil)
	created, _, _ := svc.submit(linkA, nil)
	waitFor(t, svc, settled)
	key := strings.Repeat("k", 32)
	handler := guard(key, svc.handler())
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
	files.Close()
	picture := "/media/" + created[0].ID + "/0/0"
	if ok := request(key, picture); ok.Code != http.StatusOK || !strings.HasPrefix(ok.Body.String(), "jpeg:") {
		t.Fatalf("a downloaded file is served: %d %s", ok.Code, ok.Body.String())
	}
	paths, _ := svc.files(created[0].ID)
	_ = os.Remove(paths[0])
	if ok := request(key, picture); ok.Code != http.StatusOK {
		t.Fatal("the cover outlives the file")
	}
	if request(key, "/media/"+created[0].ID+"/9/0").Code != http.StatusNotFound {
		t.Fatal("an unknown file is not found")
	}
	body := request(key, "/records").Body.String()
	if strings.Contains(body, files.URL) || strings.Contains(body, svc.downloads) {
		t.Fatal("source addresses and paths are not part of a record")
	}
	var list struct{ Records []Record }
	if json.Unmarshal([]byte(body), &list) != nil || len(list.Records) != 1 {
		t.Fatalf("records list: %s", body)
	}
}

func TestSubmitRefusesTextWithoutLinksOrTooManyLinks(t *testing.T) {
	svc, _, _ := newFixture(t)
	if _, _, p := svc.submit("今天天气不错", nil); p == nil || p.Code != "no-link" {
		t.Fatalf("no link: %+v", p)
	}
	many := linkA + "?p=1 "
	for i := 0; i < maxLinks+1; i++ {
		many += " https://b23.tv/x" + strings.Repeat("a", i+1)
	}
	if _, _, p := svc.submit(many, nil); p == nil || p.Code != "too-many-links" {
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
