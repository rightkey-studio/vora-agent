import type { LoaderFunctionArgs } from "react-router";
import { FEATURES } from "../../features.ts";
import { SITE } from "../../site.ts";
import { motion } from "motion/react";
import { Link, NavLink, Outlet, useLocation, useNavigation, type ShouldRevalidateFunction } from "react-router";
import { RingMark } from "../../components/Logo";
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

function NavItem({ to, label, count, tone }: { to: string; label: string; count?: number; tone?: "bad" | "accent" }) {
  return (
    <NavLink to={to} prefetch="intent" className="group relative shrink-0">
      {({ isActive }) => (
        <span className={`relative inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-action px-3 text-[13px] transition-colors duration-150 ${isActive ? "font-semibold text-link" : "font-medium text-ink-2 hover:bg-hover hover:text-ink"}`}>
          {isActive && <motion.span layoutId="admin-nav" className="absolute inset-0 rounded-action bg-selected" transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }} />}
          <span className="relative">{label}</span>
          {!!count && (
            <span className={`num relative min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-[18px] ${tone === "bad" ? "bg-error-soft text-error-ink" : "bg-track text-ink-2"}`}>{count}</span>
          )}
        </span>
      )}
    </NavLink>
  );
}

export default function AdminLayout({ loaderData }: { loaderData: Awaited<ReturnType<typeof loader>> }) {
  const { me, counts } = loaderData;
  const navigation = useNavigation();
  const flat = NAV.flatMap((g) => g.items);
  return (
    <div className="flex min-h-dvh flex-col">
      <NavigationProgress active={navigation.state === "loading"} />
      <header data-window-drag className="sticky top-0 z-40 flex min-h-[56px] items-center justify-between gap-4 border-b border-line glass-bar py-2 px-5 lg:pl-[max(1.25rem,var(--dsh-frame-leading-clearance,0px))]">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/" aria-label="返回资讯首页" className="flex shrink-0 items-center gap-2 text-[14px] font-semibold tracking-tight text-ink">
            <RingMark className="size-5 text-accent" />
            <span>{SITE.name} 后台</span>
          </Link>
          <nav className="no-scrollbar flex items-center gap-1 overflow-x-auto">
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
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
      <Toaster />
    </div>
  );
}
