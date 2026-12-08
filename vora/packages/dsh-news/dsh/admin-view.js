import { required, parse } from "./store.js";
import { publicArticle } from "./publication.js";
const iso = (v) => (v ? new Date(v).toISOString() : null);
export function adminView(domain, path) {
  required(path, "管理路径", 2000);
  const u = new URL(path, "http://news.invalid"),
    p = u.pathname,
    q = u.searchParams,
    store = domain.store;
  if (u.origin !== "http://news.invalid") throw Error("管理路径无效");
  const sources = domain.status().sources;
  const source = (s) => {
    const rows = store
      .all("SELECT id FROM articles WHERE source_id=?", s.id)
      .map((r) => store.article(r.id));
    return {
      ...s,
      health: !s.enabled
        ? "paused"
        : s.availability
          ? "unconfigured"
          : s.fail_count
            ? "failing"
            : s.last_ok
              ? "ok"
              : "unknown",
      last_ok_at: iso(s.last_ok),
      last_fetch_at: iso(
        store.one(
          "SELECT max(updated_at) at FROM jobs WHERE kind='collect' AND json_extract(payload,'$.sourceId')=?",
          s.id,
        )?.at,
      ),
      last_error: s.availability ?? s.error,
      next_fetch_at: iso(s.next_at),
      created_at: null,
      updated_at: iso(
        store.one(
          "SELECT max(created_at) at FROM audit WHERE subject=? AND action='source.save'",
          s.id,
        )?.at,
      ),
      items_7d: rows.filter((a) => a.discovered_at > store.now() - 604800000)
        .length,
      selected_30d: rows.filter(
        (a) => a.output?.selected && a.timeline_at > store.now() - 2592000000,
      ).length,
    };
  };
  if (p === "/api/admin/me") return { name: "DSH Host", dev: false, csrf: "" };
  if (p === "/api/admin/nav-counts")
    return {
      sources: sources.filter((s) => s.fail_count || s.availability).length,
      runs: store.one("SELECT count(*) n FROM jobs WHERE status='failed'").n,
    };
  if (p === "/api/admin/sources") {
    const order = {
      failing: 0,
      unconfigured: 1,
      degraded: 2,
      unknown: 3,
      ok: 4,
      paused: 5,
    };
    const all = sources
        .map(source)
        .sort(
          (a, b) =>
            order[a.health] - order[b.health] || a.name.localeCompare(b.name),
        ),
      filtered = all.filter(
        (s) =>
          (!q.get("q") ||
            [s.name, s.id, JSON.stringify(s.config)].some((v) =>
              v.toLowerCase().includes(q.get("q").toLowerCase()),
            )) &&
          (!q.get("kind") || s.kind === q.get("kind")) &&
          (!q.get("health") || s.health === q.get("health")) &&
          (!q.get("mode") || s.participation_mode === q.get("mode")),
      ),
      page = Math.max(1, Number(q.get("page")) || 1);
    return {
      page,
      rows: filtered.slice((page - 1) * 100, page * 100),
      totals: {
        total: all.length,
        enabled: all.filter((s) => s.enabled).length,
        failing: all.filter((s) => s.health === "failing").length,
        degraded: all.filter((s) => s.health === "unconfigured").length,
      },
    };
  }
  const match = /^\/api\/admin\/sources\/([^/]+)$/.exec(p);
  if (match) {
    const raw = sources.find((s) => s.id === decodeURIComponent(match[1]));
    if (!raw) throw Error("信源不存在");
    const items = store
        .all(
          "SELECT id FROM articles WHERE source_id=? ORDER BY discovered_at DESC",
          raw.id,
        )
        .map((r) => store.article(r.id)),
      runs = store.all(
        "SELECT * FROM jobs WHERE kind='collect' AND json_extract(payload,'$.sourceId')=? ORDER BY created_at DESC LIMIT 30",
        raw.id,
      );
    return {
      source: source(raw),
      runs: runs.map((r) => ({
        id: r.id,
        started_at: iso(r.created_at),
        finished_at: r.status === "completed" ? iso(r.updated_at) : null,
        status: r.status,
        found_count: parse(r.result)?.found ?? null,
        new_count: parse(r.result)?.created ?? null,
        error: r.error,
        detail: parse(r.result),
      })),
      items: items.slice(0, 50).map((a) => ({
        id: a.id,
        title: a.originalTitle,
        title_zh: a.output?.titleZh,
        url: a.url,
        discovered_at: iso(a.discovered_at),
        published_at: iso(a.published_at),
        processing_state: a.state,
        selected: a.output?.selected ?? null,
        visibility: publicArticle(a, store.now()) ? "public" : null,
      })),
      stats: {
        total: items.length,
        last7d: items.filter((a) => a.discovered_at > store.now() - 604800000)
          .length,
        selected: items.filter((a) => a.output?.selected).length,
      },
      history: store
        .all(
          "SELECT * FROM audit WHERE subject=? ORDER BY created_at DESC LIMIT 30",
          raw.id,
        )
        .map((r) => ({
          ...r,
          created_at: iso(r.created_at),
          actor: "DSH",
          after: parse(r.data),
          before: null,
          reason: null,
        })),
    };
  }
  if (p === "/api/admin/content") {
    const query = (q.get("q") ?? "").toLowerCase();
    return {
      rows: store
        .all("SELECT id FROM articles ORDER BY discovered_at DESC")
        .map((r) => store.article(r.id))
        .filter((a) =>
          [a.id, a.url, a.originalTitle, a.output?.titleZh].some((s) =>
            String(s ?? "")
              .toLowerCase()
              .includes(query),
          ),
        )
        .slice(0, 50)
        .map((a) => ({
          id: a.id,
          title: a.output?.titleZh ?? a.originalTitle,
          url: a.url,
          source: a.source.name,
          discovered_at: iso(a.discovered_at),
          processing_state: a.state,
          visibility: publicArticle(a, store.now()) ? "public" : null,
          selected: a.output?.selected ?? null,
          score: a.output?.score ?? null,
        })),
    };
  }
  if (p === "/api/admin/audit") {
    const page = Math.max(1, Number(q.get("page")) || 1);
    return {
      page,
      rows: store
        .all(
          "SELECT * FROM audit WHERE action LIKE ? AND subject LIKE ? ORDER BY id DESC LIMIT 100 OFFSET ?",
          (q.get("action") ?? "") + "%",
          "%" +
            (q.get("subject") ?? "").replace(/^(?:source|content):/, "") +
            "%",
          (page - 1) * 100,
        )
        .map((r) => ({
          ...r,
          actor: "DSH",
          created_at: iso(r.created_at),
          after: parse(r.data),
          before: null,
          reason: null,
        })),
    };
  }
  throw Error("不支持的管理路径");
}
