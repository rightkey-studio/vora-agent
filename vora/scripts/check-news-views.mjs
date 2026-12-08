import assert from "node:assert/strict";
import { mkdtempSync, rmSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NewsStore } from "../packages/dsh-news/dsh/store.js";
import { NewsEngine } from "../packages/dsh-news/dsh/engine.js";
import { NewsDomain } from "../packages/dsh-news/dsh/domain.js";
import { effectiveSettings } from "../packages/dsh-news/dsh/config.js";
const dir = realpathSync(mkdtempSync(join(tmpdir(), "news-views-"))),
  now = Date.parse("2026-09-29T12:00:00Z");
const store = new NewsStore(join(dir, "news.sqlite"), { now: () => now });
const engine = new NewsEngine({}, store, {
    settings: () => effectiveSettings({}),
    model: {},
  }),
  domain = new NewsDomain(engine);
engine.tick = () => assert.fail("reading a page must not start AI work");
try {
  const sources = store.sources(),
    official = sources.find((s) => s.first_party),
    secondary = sources.find((s) => !s.first_party);
  const add = (name, source, at, selected = true) => {
    const { id } = store.ingest(source, {
      title: name,
      url: `https://example.com/${name}`,
      bodyText: "body",
      publishedAt: new Date(at),
    });
    store.saveAnalysis(
      id,
      1,
      { prefilter: { receiptId: null } },
      {
        relevance: "pass",
        selected,
        titleZh: name,
        summaryZh: "summary",
        category: "ai-models",
        tags: ["模型发布"],
        subjects: ["openai"],
        score: 80,
      },
    );
    store.run(
      "UPDATE articles SET visible_after=?,timeline_at=? WHERE id=?",
      now - 1,
      at,
      id,
    );
    return id;
  };
  const earliest = add("first secondary", secondary, now - 5000),
    officialId = add("official", official, now - 4000),
    followup = add("development", secondary, now - 2000),
    unselected = add("unselected report", secondary, now - 1000, false);
  store.run(
    "INSERT INTO stories(id,title,created_at,updated_at) VALUES(?,?,?,?)",
    "story",
    "A story",
    now,
    now,
  );
  store.run(
    "INSERT INTO facts(id,story_id,title,created_at) VALUES(?,?,?,?)",
    1,
    "story",
    "Root fact",
    now,
  );
  store.run(
    "INSERT INTO facts(id,story_id,title,created_at) VALUES(?,?,?,?)",
    2,
    "story",
    "New fact",
    now,
  );
  for (const [id, fact] of [
    [earliest, 1],
    [officialId, 1],
    [followup, 2],
    [unselected, 2],
  ]) {
    store.run("INSERT INTO members VALUES(?,?,0,'report')", id, fact);
  }
  const read = (path) => domain.dispatch("site/get", { path });
  const feed = await read("/api/site/timeline");
  assert.equal(feed.cards.length, 1, "one story occupies one feed slot");
  assert.equal(
    feed.cards[0].item.id,
    officialId,
    "first-party representative of initiating fact",
  );
  assert.equal(
    feed.cards[0].anchorAt,
    new Date(now - 2000).toISOString(),
    "a repeat report cannot bump the first-seen development",
  );
  assert.equal(feed.cards[0].group.reportCount, 4);
  assert.equal(feed.cards[0].group.developmentCount, 2);
  assert.equal(feed.cards[0].group.latestDevelopment.title, "New fact");
  const firstParty = await read("/api/site/timeline?channel=firstParty");
  assert.equal(
    firstParty.cards[0].group,
    null,
    "group counts respect the filter",
  );
  assert.equal(
    (await read("/api/site/pool")).total,
    4,
    "all feed retains each source report",
  );
  assert.equal(
    (await read(`/api/site/items/${officialId}`)).links.original,
    "https://example.com/official",
  );
  assert.equal((await read("/api/site/stories/story")).developments.length, 2);
  assert.equal((await read("/api/site/groups/1/reports")).reports.length, 2);
  assert.equal(
    (await read("/api/site/reports/daily/latest-page")).report,
    null,
  );
  await assert.rejects(read("https://evil.example/api/site/pool"), /无效/);
  await assert.rejects(read("/api/site/timeline?cursor=bad"), /游标/);
  for (let i = 0; i < 35; i++)
    add("standalone-" + i, secondary, now - 10000 - i);
  const first = await read("/api/site/timeline"),
    next = await read("/api/site/timeline?cursor=" + first.nextCursor);
  assert.ok(first.nextCursor);
  assert.equal(
    new Set([...first.cards, ...next.cards].map((c) => c.key)).size,
    36,
  );
  await assert.rejects(
    read("/api/site/timeline?channel=firstParty&cursor=" + first.nextCursor),
    /游标/,
  );
  assert.equal(store.one("SELECT count(*) n FROM receipts").n, 0);
  assert.equal(store.one("SELECT count(*) n FROM jobs").n, 0);
  console.log(
    "news view checks passed: upstream representative/grouping, filtered counts, stable cursor, detail/story/report contracts, URL boundaries and no AI side effects",
  );
} finally {
  store.close();
  rmSync(dir, { recursive: true, force: true });
}
