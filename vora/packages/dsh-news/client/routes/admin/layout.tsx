import type { LoaderFunctionArgs } from "react-router";
import { FEATURES } from "../../features.ts";
import { SITE } from "../../site.ts";
import { Link, NavLink, Outlet, useLocation, useNavigation, type ShouldRevalidateFunction } from "react-router";
import { buttonClass } from "../../components/ui/Controls";
import { NavigationProgress } from "../../components/shell/Chrome";
import type { AdminMe } from "../../features/admin/action";
import { Toaster } from "../../features/admin/toast";
import { adminGet } from "../../lib/admin.server";

type Counts = Partial<Record<"feedback" | "sources" | "runs" | "monitor", number>>;

export async function loader({ request }: LoaderFunctionArgs) {
  const [me, counts] = await Promise.all([adminGet<AdminMe>(request, "/api/admin/me"), adminGet<Counts>(request, "/api/admin/nav-counts").catch(() => ({}) as Counts)]);
  return { me, counts };
}

// Counts follow every navigation and command; the identity does not change.
export const shouldRevalidate: ShouldRevalidateFunction = () => true;



const NAV: Array<{ group: string; items: Array<{ to: string; label: string; count?: keyof Counts; tone?: "bad" | "accent" }> }> = [
  {
    group: "内容",
    items: [
      { to: "/admin/content", label: "内容诊断" },
      { to: "/admin/import", label: "内容导入" },
      { to: "/admin/reports", label: "报告管理" },
      { to: "/admin/sources", label: "信源", count: "sources", tone: "bad" },
      ...(FEATURES.codexResetMonitor ? [{ to: "/admin/monitor", label: "Codex 重置", count: "monitor" as const, tone: "accent" as const }] : []),
    ],
  },
  {
    group: "系统",
    items: [
      { to: "/admin/runs", label: "运行", count: "runs", tone: "bad" },
      { to: "/admin/models", label: "模型与设置" },
      { to: "/admin/selectbench", label: "精选评测" },
      { to: "/admin/prompts", label: "流程与提示词" },
      { to: "/admin/audit", label: "审计记录" },
    ],
  },
];

// A view tab in the window band; the host draws the segmented track and the selected block (DESIGN.md §7.2).
function NavItem({ to, label, count, tone }: { to: string; label: string; count?: number; tone?: "bad" | "accent" }) {
  return (
    <NavLink to={to} prefetch="intent">
      {label}
      {!!count && (
        <span className={`num min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-[18px] ${tone === "bad" ? "bg-error-soft text-error-ink" : "bg-track text-ink-2"}`}>{count}</span>
      )}
    </NavLink>
  );
}

export default function AdminLayout({ loaderData }: { loaderData: Awaited<ReturnType<typeof loader>> }) {
  const { me, counts } = loaderData;
  const navigation = useNavigation();
  const flat = NAV.flatMap((g) => g.items);
  return (
    <div className="flex h-full flex-col">
      <NavigationProgress active={navigation.state === "loading"} />
      <header data-window-drag data-vora-band className="justify-between gap-4 px-5 lg:pl-[max(1.25rem,var(--dsh-frame-leading-clearance,0px))]">
        <div className="flex min-w-0 items-center gap-3">
          <h1 data-vora-band-title>{SITE.name} 后台</h1>
          <nav data-vora-band-tabs className="no-scrollbar min-w-0 overflow-x-auto" aria-label="后台导航">
            {flat.map((i) => (
              <NavItem key={i.to} to={i.to} label={i.label} count={i.count ? counts[i.count] : undefined} tone={i.tone} />
            ))}
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-[12px] text-ink-3">
          <Link to="/" className={buttonClass("secondary", "sm")}>
            返回资讯
          </Link>
          {me.dev && <span className="rounded-action bg-warn-soft px-2 text-[11px] font-medium text-warn-ink">开发</span>}
        </div>
      </header>
      <main data-vora-stage-panel className="news-scroll min-h-0 min-w-0 flex-1">
        <Outlet />
      </main>
      <Toaster />
    </div>
  );
}
