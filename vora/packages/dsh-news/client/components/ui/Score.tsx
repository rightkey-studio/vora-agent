/**
 * The AI score as a small pill, set apart by tier instead of drawn as a bar: strong picks (85+) on the neutral
 * selection wash, solid ones (70+) outlined in the strong line with ink text, the rest as quiet text. The score itself is unchanged.
 */
const TIERS = [
  { min: 85, className: "bg-selected text-ink ring-line-strong" },
  { min: 70, className: "text-ink ring-line-strong" },
  { min: 0, className: "text-ink-3 ring-line-strong" },
];

/** "AI 评分 · 88" on desktop cards; `compact` keeps only the number (phones). */
export function ScoreLabel({ score, compact = false }: { score: number | null; compact?: boolean }) {
  if (score === null) return null;
  const value = Math.round(score);
  const tier = TIERS.find((t) => value >= t.min)!;
  return (
    <span
      role={compact ? "img" : undefined}
      aria-label={compact ? `AI 评分 ${value} 分` : undefined}
      className={`inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-action px-2 ring-1 ring-inset ${tier.className}`}
    >
      {!compact && (
        <>
          <span className="text-[11px] font-medium leading-none">AI 评分</span>
          <span className="h-2.5 w-px bg-current opacity-25" aria-hidden="true" />
        </>
      )}
      <span className="mono text-[12px] font-semibold leading-none tabular-nums">{value}</span>
    </span>
  );
}
