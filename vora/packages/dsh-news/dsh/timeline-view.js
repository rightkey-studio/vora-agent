// AIHOT publication/timeline.ts, adapted to the plugin's SQLite publications.
// A story occupies one slot: the initiating fact represents it; a new fact advances its anchor.
export function timelineCards(store, pool, summary) {
  const membership = new Map(
    store
      .all(
        "SELECT m.article_id,m.fact_id,f.story_id,f.title FROM members m JOIN facts f ON f.id=m.fact_id",
      )
      .map((row) => [row.article_id, row]),
  );
  const firstSeen = (rows) => Math.min(...rows.map((a) => a.timeline_at));
  const representative = (rows) =>
    [...rows].sort(
      (a, b) =>
        Number(b.source.first_party) - Number(a.source.first_party) ||
        Number(Boolean(b.bodyHtml)) - Number(Boolean(a.bodyHtml)) ||
        (b.output.score ?? 0) - (a.output.score ?? 0) ||
        a.timeline_at - b.timeline_at ||
        a.id.localeCompare(b.id),
    )[0];
  const groups = new Map();
  for (const article of pool) {
    const member = membership.get(article.id);
    const key = member ? `s${member.story_id}` : `a${article.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(article);
  }
  return [...groups]
    .flatMap(([key, reports]) => {
      const selected = reports.filter((a) => a.output.selected);
      if (!selected.length) return [];
      if (key.startsWith("a"))
        return [
          {
            key,
            anchorAt: new Date(selected[0].timeline_at).toISOString(),
            item: summary(selected[0]),
            group: null,
          },
        ];
      const facts = new Map();
      for (const report of reports) {
        const fact = membership.get(report.id).fact_id;
        if (!facts.has(fact)) facts.set(fact, []);
        facts.get(fact).push(report);
      }
      const ordered = [...facts].sort(
        (a, b) => firstSeen(a[1]) - firstSeen(b[1]) || a[0] - b[0],
      );
      const selectedFacts = ordered.filter(([, rows]) =>
        rows.some((a) => a.output.selected),
      );
      const [mainFact, mainReports] = ordered[0];
      const rep = representative(
        (facts.get(mainFact).some((a) => a.output.selected)
          ? facts.get(mainFact)
          : selectedFacts[0][1]
        ).filter((a) => a.output.selected),
      );
      const [latestFact, latestReports] = selectedFacts.at(-1);
      const group = {
        factId: String(mainFact),
        story: summary(rep).story,
        additionalSourceCount: Math.max(
          0,
          new Set(mainReports.map((a) => a.source_id)).size - 1,
        ),
        reportCount: selectedFacts.reduce((n, [, rows]) => n + rows.length, 0),
        developmentCount: selectedFacts.length,
        latestDevelopment:
          latestFact === mainFact
            ? null
            : {
                factId: String(latestFact),
                title: membership.get(latestReports[0].id).title,
                at: new Date(firstSeen(latestReports)).toISOString(),
              },
      };
      return [
        {
          key,
          anchorAt: new Date(firstSeen(latestReports)).toISOString(),
          item: summary(rep),
          group:
            group.reportCount > 1 || group.developmentCount > 1 ? group : null,
        },
      ];
    })
    .sort(
      (a, b) =>
        b.anchorAt.localeCompare(a.anchorAt) || b.key.localeCompare(a.key),
    );
}
