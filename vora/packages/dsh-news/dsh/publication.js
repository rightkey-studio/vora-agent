export function historical(a) {
  return Boolean(a.backfill && (!a.published_at || a.discovered_at - a.published_at > 172800000))
}
export function publicArticle(a, now = Date.now()) {
  return Boolean(
    a &&
    a.state === 'analyzed' &&
    a.output?.relevance === 'pass' &&
    a.source.participation_mode === 'editorial' &&
    a.output.titleZh &&
    a.output.summaryZh &&
    a.visible_after <= now,
  )
}
export function publicView(a) {
  return {
    id: a.id,
    title: a.output.titleZh,
    summary: a.output.summaryZh,
    score: a.output.score,
    selected: a.output.selected,
    category: a.output.category,
    tags: a.output.tags,
    source: { id: a.source.id, name: a.source.name, firstParty: a.source.first_party },
    url: a.url,
    at: a.timeline_at,
    backfill: Boolean(a.backfill),
    storyId: a.story_id,
    starred: Boolean(a.starred),
    readAt: a.read_at,
  }
}
