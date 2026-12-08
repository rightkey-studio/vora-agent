import { timelineCards } from "./timeline-view.js";
import { publicArticle, publicView } from "./publication.js";
import { required, parse } from "./store.js";
const iso = (value) => (value ? new Date(value).toISOString() : null);
const day = (value) =>
  new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
export async function siteView(domain, path) {
  required(path, "页面数据路径", 2000);
  const url = new URL(path, "http://news.invalid"),
    p = url.pathname,
    q = url.searchParams;
  if (url.origin !== "http://news.invalid" || !p.startsWith("/api/site/"))
    throw Error("页面数据路径无效");
  const store = domain.store,
    now = store.now(),
    generatedAt = iso(now);
  const articles = () =>
    store
      .all("SELECT id FROM articles ORDER BY timeline_at DESC,id DESC")
      .map((r) => store.article(r.id))
      .filter((a) => publicArticle(a, now));
  const summary = (a) => ({
    ...publicView(a),
    revision: a.revision,
    originalTitle: a.originalTitle,
    reason: a.output.reasonZh ?? null,
    source: {
      id: a.source.id,
      name: a.source.name,
      kind: a.source.kind,
      firstParty: a.source.first_party,
      iconUrl: null,
    },
    links: { aihot: `/items/${a.id}`, original: a.url },
    publishedAt: iso(a.published_at),
    discoveredAt: iso(a.discovered_at),
    timelineAt: iso(a.timeline_at),
    tags: a.output.tags ?? [],
    channel: a.source.kind === "x_search" ? "x" : "news",
    x: a.xPost ? { ...a.xPost, media: a.xPost.media ?? [] } : null,
    story: a.story_id
      ? {
          publicId: a.story_id,
          title:
            store.one("SELECT title FROM stories WHERE id=?", a.story_id)
              ?.title ?? "",
        }
      : null,
  });
  const filters = {
    channel: q.get("channel") ?? "all",
    category: q.get("category"),
    tag: q.get("tag"),
    topic: q.get("topic"),
  };
  const filter = (a, selected = false) =>
    (!selected || a.output.selected) &&
    (!filters.category || a.output.category === filters.category) &&
    (!filters.tag || a.output.tags?.includes(filters.tag)) &&
    (filters.channel === "all" ||
      (filters.channel === "firstParty" && a.source.first_party) ||
      (filters.channel === "x" && a.source.kind === "x_search") ||
      (filters.channel === "news" && a.source.kind !== "x_search"));
  const group = (a) => {
    const fact = store.one(
      "SELECT f.* FROM facts f JOIN members m ON m.fact_id=f.id WHERE m.article_id=?",
      a.id,
    );
    if (!fact) return null;
    const peers = store
      .all("SELECT m.article_id FROM members m WHERE m.fact_id=?", fact.id)
      .map((r) => store.article(r.article_id))
      .filter((a) => publicArticle(a, now));
    const s = store.one("SELECT * FROM stories WHERE id=?", fact.story_id);
    return {
      factId: String(fact.id),
      story: s ? { publicId: s.id, title: s.title } : null,
      additionalSourceCount: Math.max(
        0,
        new Set(peers.map((a) => a.source_id)).size - 1,
      ),
      reportCount: peers.length,
      developmentCount: store.one(
        "SELECT count(*) n FROM facts WHERE story_id=?",
        fact.story_id,
      ).n,
    };
  };
  const story = async (id) => {
    const s = await domain.dispatch("story/get", { id }),
      items = s.items.map((i) => store.article(i.id)),
      sources = [
        ...new Map(items.map((a) => [a.source_id, a.source])).values(),
      ];
    const rows = items.map((a) => ({
      ...summary(a),
      source: summary(a).source,
      publishedAt: iso(a.published_at ?? a.discovered_at),
      originalUrl: a.url,
      factId: String(
        store.one("SELECT fact_id FROM members WHERE article_id=?", a.id)
          ?.fact_id ?? "",
      ),
    }));
    const facts = store
      .all(
        "SELECT * FROM facts WHERE story_id=? ORDER BY created_at DESC",
        s.id,
      )
      .flatMap((f) => {
        const peers = rows.filter((r) => r.factId === String(f.id));
        return peers.length
          ? [
              {
                factId: String(f.id),
                title: f.title ?? peers[0].title,
                occurredAt: iso(f.occurred_at),
                firstReportAt: peers.at(-1).publishedAt,
                reportCount: peers.length,
                representative:
                  peers.find((r) => r.source.firstParty) ?? peers[0],
              },
            ]
          : [];
      });
    const ranking = await domain.dispatch("hot/list");
    const rank = ranking.findIndex((h) => h.id === s.id);
    const hot = ranking[rank];
    const signals = store.all(
      "SELECT participant,kind,observed_at FROM signals WHERE story_id=? AND observed_at<=?",
      s.id,
      now,
    );
    const previous = new Set(
      signals
        .filter((r) => r.observed_at <= now - 21600000)
        .map((r) => r.participant),
    );
    return {
      publicId: s.id,
      title: s.title,
      status: "active",
      reportCount: items.length,
      sourceCount: sources.length,
      firstReportAt: rows.length
        ? rows.map((r) => r.publishedAt).sort()[0]
        : null,
      latestAt: rows.length
        ? rows
            .map((r) => r.publishedAt)
            .sort()
            .at(-1)
        : null,
      digest: s.digest ?? null,
      digestUpdatedAt: iso(s.updated_at),
      summary: s.summary ?? null,
      excerpt: null,
      latest: s.latest ?? null,
      whyHot: {
        participants48h: new Set(
          signals
            .filter((r) => r.observed_at > now - 172800000)
            .map((r) => r.participant),
        ).size,
        newParticipants6h: new Set(
          signals
            .filter(
              (r) =>
                r.observed_at > now - 21600000 && !previous.has(r.participant),
            )
            .map((r) => r.participant),
        ).size,
        recentReports24h: items.filter((a) => a.timeline_at > now - 86400000)
          .length,
        observationComplete: false,
        rank: rank < 0 ? null : rank + 1,
        heat: hot?.heat ?? null,
      },
      developments: facts,
      officialReports: rows.filter((r) => r.source.firstParty),
      timeline: rows,
      heat: [],
      related: [],
    };
  };
  const hot = async () =>
    Promise.all(
      (await domain.dispatch("hot/list")).map(async (h, i) => {
        const s = await story(h.id),
          names = [...new Set(s.timeline.map((r) => r.source.name))];
        return {
          rank: i + 1,
          story: { publicId: h.id, title: h.title },
          heat: h.heat,
          trend: "unknown",
          trendPct: null,
          badges: [],
          participantCount: h.participants,
          sourceCount: s.sourceCount,
          signalCount: Math.max(0, h.participants - s.sourceCount),
          reportCount: s.reportCount,
          sourceNames: names,
          latestAt: s.latestAt,
          firstReportAt: s.firstReportAt,
          representative: s.timeline[0]
            ? {
                id: s.timeline[0].id,
                url: s.timeline[0].originalUrl,
                sourceName: s.timeline[0].source.name,
              }
            : null,
          participants: names.map((name) => ({
            name,
            kind: "editorial",
            iconUrl: null,
          })),
          spark: [],
          summary: h.digest ?? h.summary ?? null,
          latest: h.latest ?? null,
          cover: null,
        };
      }),
    );
  if (p === "/api/site/hot")
    return {
      computedAt: generatedAt,
      ruleVersion: "upstream-48h",
      windowHours: 48,
      entries: await hot(),
    };
  if (p === "/api/site/pool" || p === "/api/site/timeline") {
    const selected = p.endsWith("timeline"),
      query = (q.get("q") ?? "").toLowerCase(),
      page = Math.min(50, Math.max(1, Number(q.get("page")) || 1)),
      size = 30;
    const rows = articles().filter(
      (a) =>
        filter(a, false) &&
        (!query ||
          [
            a.originalTitle,
            a.bodyText,
            a.output.titleZh,
            a.output.summaryZh,
          ].some((t) =>
            String(t ?? "")
              .toLowerCase()
              .includes(query),
          )),
    );
    const offset = selected
      ? Math.max(0, Number(q.get("cursor")) || 0)
      : (page - 1) * size;
    if (!selected)
      return {
        filters: {
          ...filters,
          q: q.get("q"),
          tab: q.get("tab") === "relevance" ? "relevance" : "time",
        },
        items: rows.slice(offset, offset + size).map(summary),
        page,
        pageCount: Math.ceil(rows.length / size),
        total: rows.length,
        todayCount: rows.filter((a) => day(a.timeline_at) === day(now)).length,
        freshness: generatedAt,
        generatedAt,
      };
    const cards = timelineCards(store, rows, summary);
    const binding = JSON.stringify(filters),
      cursor = q.get("cursor");
    let after = null;
    if (cursor) {
      try {
        after = JSON.parse(Buffer.from(cursor, "base64url").toString());
        if (
          after.binding !== binding ||
          typeof after.anchorAt !== "string" ||
          typeof after.key !== "string"
        )
          throw Error();
      } catch {
        throw Error("分页游标无效");
      }
    }
    const remaining = after
      ? cards.filter(
          (c) =>
            c.anchorAt < after.anchorAt ||
            (c.anchorAt === after.anchorAt && c.key < after.key),
        )
      : cards;
    const pageCards = remaining.slice(0, size),
      last = pageCards.at(-1);
    return {
      filters,
      cards: pageCards,
      nextCursor:
        remaining.length > size
          ? Buffer.from(
              JSON.stringify({
                binding,
                anchorAt: last.anchorAt,
                key: last.key,
              }),
            ).toString("base64url")
          : null,
      refreshAt: iso(now + 60000),
      hot: (await hot()).map((e) => ({
        ...e,
        title: e.story.title,
        storyPublicId: e.story.publicId,
        itemId: null,
      })),
      dayCounts: cards.reduce(
        (out, c) => (
          (out[day(c.anchorAt)] = (out[day(c.anchorAt)] ?? 0) + 1),
          out
        ),
        {},
      ),
      generatedAt,
    };
  }
  if (p === "/api/site/items/availability") {
    const ids = (q.get("ids") ?? "").split(",");
    return Object.fromEntries(
      ids.map((id) => [
        id,
        publicArticle(store.article(id), now) ? "public" : "unavailable",
      ]),
    );
  }
  const itemMatch = /^\/api\/site\/items\/([^/]+)(?:\/(original))?$/.exec(p);
  if (itemMatch) {
    const a = store.article(itemMatch[1]),
      detail = domain.detail(itemMatch[1]);
    return {
      ...summary(a),
      readingMode: detail.fullText ? "full" : "summary-only",
      author: a.author ?? null,
      language: a.language ?? null,
      body: {
        zh: detail.translation?.html ?? detail.bodyHtml,
        original: detail.bodyHtml,
        zhKind: detail.translation ? "translation" : "original",
        complete: Boolean(detail.bodyHtml),
      },
      outline: [],
      relatedStories: [],
      indexable: false,
      markdownAvailable: false,
      group: group(a),
      hasTranslation: Boolean(detail.translation),
      bodyLanguage: itemMatch[2] ? "original" : "zh",
    };
  }
  const storyMatch =
    /^\/api\/site\/stories\/([^/]+)(?:\/(followups|developments))?$/.exec(p);
  if (storyMatch) {
    const s = await story(storyMatch[1]);
    if (storyMatch[2] === "followups")
      return {
        items: s.developments.map((d) => ({
          factId: d.factId,
          representative: {
            id: d.representative.id,
            title: d.title,
            source: d.representative.source,
            timelineAt: d.representative.timelineAt,
          },
        })),
        more: false,
      };
    if (storyMatch[2] === "developments")
      return {
        story: { publicId: s.publicId, title: s.title },
        revision: String(store.cursor()),
        developments: s.developments.map((d) => ({
          ...d,
          representative: summary(store.article(d.representative.id)),
        })),
        nextCursor: null,
      };
    return s;
  }
  const factMatch = /^\/api\/site\/groups\/([^/]+)\/reports$/.exec(p);
  if (factMatch) {
    const peers = store
      .all("SELECT article_id FROM members WHERE fact_id=?", factMatch[1])
      .map((r) => store.article(r.article_id))
      .filter((a) => publicArticle(a, now));
    return {
      factId: factMatch[1],
      revision: String(store.cursor()),
      reports: peers.map((a) => ({ ...summary(a), originalUrl: a.url })),
      nextCursor: null,
    };
  }
  const topicMatch = /^\/api\/site\/topics(?:\/([^/]+))?$/.exec(p);
  if (topicMatch) {
    const { topics } = await domain.dispatch("topics/list"),
      all = articles().filter((a) => a.output.selected),
      rowsFor = (t) =>
        all.filter(
          (a) =>
            (t.tags ?? []).some((tag) => a.output.tags?.includes(tag)) ||
            (t.entityId && a.output.subjects?.includes(t.entityId)),
        ),
      shape = (t) => ({
        ...t,
        total: rowsFor(t).length,
        recent: rowsFor(t).filter((a) => a.timeline_at > now - 604800000)
          .length,
        indexable: false,
        latestAt: iso(rowsFor(t)[0]?.timeline_at),
        related: [],
      });
    if (!topicMatch[1]) return { topics: topics.map(shape) };
    const t = topics.find((t) => t.slug === topicMatch[1]);
    if (!t) throw Error("主题不存在");
    const page = Math.max(1, Number(q.get("page")) || 1),
      rows = rowsFor(t);
    return {
      topic: shape(t),
      items: rows.slice((page - 1) * 20, page * 20).map(summary),
      page,
      pageCount: Math.ceil(rows.length / 20),
    };
  }
  const reportMatch =
    /^\/api\/site\/reports\/(daily|weekly|monthly)(?:\/(.*))?$/.exec(p);
  if (reportMatch) {
    const kind = reportMatch[1],
      key = reportMatch[2],
      index = (await domain.dispatch("reports/list"))
        .filter((r) => r.kind === kind)
        .map((r) => {
          const content = domain.report(kind, r.key).content;
          return {
            key: r.key,
            title: content.headline ?? content.lead?.title ?? null,
            generatedAt: iso(r.created_at),
            count:
              content.metrics?.totalEvents ??
              content.metrics?.totalStories ??
              0,
          };
        });
    const makeReport = async (key) => {
      const r = await domain.dispatch("reports/get", { kind, key });
      if (!r) return null;
      const c = r.content,
        cite = (e) => ({
          ...e,
          sourceIconUrl: null,
          sourceId: e.sourceId ?? null,
          firstParty: Boolean(e.firstParty),
          available: Boolean(
            e.itemId && publicArticle(store.article(e.itemId), now),
          ),
          storyPublicId: e.itemId ? store.article(e.itemId)?.story_id : null,
          publishedAt: e.publishedAt ?? null,
        }),
        sections = (
          c.sections ??
          c.themes?.map((t) => ({
            label: t.heading,
            summary: t.summary,
            items: t.storyRefs,
          })) ??
          []
        ).map((s) => ({
          ...s,
          summary: s.summary ?? null,
          items: s.items.map(cite),
        })),
        stories = sections.flatMap((s) =>
          s.items.map((i) => ({ ...i, label: s.label })),
        );
      return {
        kind,
        key: r.key,
        title: c.headline ?? c.lead?.title ?? c.title ?? `AI 日报 · ${r.key}`,
        windowStart: iso(r.start_at),
        windowEnd: iso(r.end_at),
        generatedAt: iso(r.created_at),
        revision: r.revision ?? 1,
        lead: c.lead ?? null,
        overview: c.overview ?? null,
        highlights: (c.highlights ?? []).map(cite),
        sections,
        stories,
        flashes: (c.flashes ?? []).map(cite),
        cover: null,
        metrics: c.metrics ?? {},
        readingMinutes: Math.max(1, Math.ceil(stories.length * 1.5)),
        prev: index[index.findIndex((i) => i.key === r.key) + 1]?.key ?? null,
        next: index[index.findIndex((i) => i.key === r.key) - 1]?.key ?? null,
      };
    };
    if (!key || key.startsWith("navigation/")) return { items: index };
    if (key.startsWith("months/"))
      return { items: index.filter((i) => i.key.startsWith(key.slice(7))) };
    if (key === "latest-page")
      return {
        index,
        report: index[0] ? await makeReport(index[0].key) : null,
      };
    const r = await makeReport(key);
    if (!r) throw Error("报告不存在");
    return r;
  }
  throw Error("不支持的页面数据路径");
}
