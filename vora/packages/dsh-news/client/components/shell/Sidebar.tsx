import { SITE } from "../../site.ts";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { Wordmark } from "../Logo";
import { useChangelogSeen } from "../../lib/local-state";
import { SIDEBAR, tabIsActive, type NavItem } from "./nav";
import { ThemeSwitch } from "./ThemeSwitch";

/** True while the changelog has an entry newer than the one this reader last opened. */
export function useChangelogDot(latestVersion: string | null): boolean {
  const seen = useChangelogSeen();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !latestVersion) return false;
  return !seen || seen < latestVersion;
}

function SideLink({ item, dot }: { item: NavItem; dot: boolean }) {
  const { pathname } = useLocation();
  const isActive = tabIsActive(item, pathname);
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      prefetch="intent"
      aria-current={isActive ? "page" : undefined}
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-action px-3 text-[13px] transition-colors duration-150 ${
        isActive ? "bg-selected font-medium text-ink" : "font-medium text-ink-2 hover:bg-hover hover:text-ink"
      }`}
    >
      <span className={`flex shrink-0 items-center justify-center ${isActive ? "text-link" : "text-ink-3"}`}>
        <Icon size={16} />
      </span>
      <span>{item.label}</span>
      {dot && item.changelog && <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-label="有新的更新" />}
    </Link>
  );
}

export function Sidebar({ changelogVersion }: { changelogVersion: string | null }) {
  const dot = useChangelogDot(changelogVersion);
  const primaryItems = SIDEBAR.filter((section) => section.title !== "更多").flatMap((section) => section.items);
  const trailingItems = SIDEBAR.filter((section) => section.title === "更多").flatMap((section) => section.items);
  return (
    <header data-window-drag className="sticky top-0 z-30 hidden h-[56px] shrink-0 items-center justify-between gap-4 border-b border-line glass-bar px-5 lg:flex lg:pl-[max(1.25rem,var(--dsh-frame-leading-clearance,0px))]">
      <div className="flex min-w-0 items-center gap-4">
        <Link to="/" className="flex shrink-0 items-center gap-2 text-ink" aria-label={`${SITE.name} 首页`}>
          <Wordmark size={20} />
        </Link>
        <nav className="no-scrollbar flex items-center gap-1 overflow-x-auto" aria-label="主导航">
          {primaryItems.map((item) => (
            <SideLink key={item.to} item={item} dot={dot} />
          ))}
        </nav>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {trailingItems.map((item) => (
          <SideLink key={item.to} item={item} dot={dot} />
        ))}
      </div>
    </header>
  );
}
