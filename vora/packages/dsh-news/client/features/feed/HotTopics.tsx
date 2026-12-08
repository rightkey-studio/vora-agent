import { Link } from "react-router";
import type { HotStripEntry } from "../../../contracts/site";
import { IconArrowRight, IconMinus, IconTrendDown, IconTrendUp } from "../../components/icons";
import { Faces } from "../hot/Faces";

// The top three carry the accent; the rest stay quiet.
const RANK_COLOR = "text-[15px] font-semibold text-link";

function hrefOf(e: HotStripEntry): string {
  return e.storyPublicId ? `/story/${e.storyPublicId}` : e.itemId ? `/items/${e.itemId}` : "/hot";
}

/** Where the heat is heading, as a small arrow (a "新" mark for a story new to the ranking). */
function TrendMark({ trend }: { trend: HotStripEntry["trend"] }) {
  if (trend === "up") return <IconTrendUp size={14} className="text-link" aria-label="热度上升" />;
  if (trend === "down") return <IconTrendDown size={14} className="text-ink-4" aria-label="热度回落" />;
  if (trend === "new") return <span className="rounded-full px-1.5 text-[10.5px] font-semibold leading-4 text-ink-3 ring-1 ring-inset ring-line">新</span>;
  if (trend === "unknown") return null; // sources behind on collection: no comparison to show
  return <IconMinus size={14} className="text-ink-4" aria-label="热度持平" />;
}

/**
 * The top of the hot ranking on the home page, kept quiet: a live dot, coloured ranks and titles, then
 * columns of fixed width so every row lines up — who is talking (精选组 faces, from sm), "N 热度" and an arrow for
 * where it is heading. The whole row lights up on hover.
 */
export function HotTopics({ entries }: { entries: HotStripEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <section
      aria-labelledby="hot-topics"
      className="card relative mb-6 overflow-hidden px-4 pb-2 pt-3.5 lg:px-5"
    >
      <div className="mb-1 flex items-center justify-between">
        <h2 id="hot-topics" className="flex items-center gap-2 text-[14px] font-semibold text-ink">
          <span className="size-2 rounded-full bg-accent" aria-hidden="true" />
          当前热点
        </h2>
        <Link to="/hot" className="group inline-flex items-center gap-1 text-[12.5px] text-ink-3 transition-colors hover:text-link">
          完整榜单 <IconArrowRight size={13} className="transition-transform duration-200 group-hover:translate-x-0.5" />
        </Link>
      </div>
      <ol>
        {entries.slice(0, 5).map((e, i) => (
          <li key={e.rank}>
            <Link
              to={hrefOf(e)}
              className="group -mx-2 grid grid-cols-[20px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-tile px-2 py-2 transition-colors hover:bg-hover sm:grid-cols-[20px_minmax(0,1fr)_120px_64px_20px] sm:gap-x-4 hover:bg-hover"
            >
              <span className={`num text-center leading-none ${i < 3 ? RANK_COLOR : "text-[14px] font-semibold text-ink-4"}`}>{e.rank}</span>
              <span className="line-clamp-2 min-w-0 text-[14px] font-semibold leading-[1.5] text-ink transition-colors group-hover:text-link lg:line-clamp-1">{e.title}</span>
              <span className="hidden justify-end sm:flex">
                <Faces interactive={false} participants={e.participants} total={e.participantCount} size={20} />
              </span>
              <span className="flex items-center justify-end gap-2.5 sm:contents">
                <span className="whitespace-nowrap text-right text-[12.5px] text-ink-4" title="热度指数">
                  <span className="num text-[13.5px] font-semibold text-ink-2">{Math.round(e.heat)}</span> 热度
                </span>
                <span className="flex w-5 justify-center">
                  <TrendMark trend={e.trend} />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
