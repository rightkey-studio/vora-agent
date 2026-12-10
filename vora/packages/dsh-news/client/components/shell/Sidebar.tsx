import { SITE } from "../../site.ts";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { useChangelogSeen } from "../../lib/local-state";
import { buttonClass } from "../ui/Controls";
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

// A view tab in the window band: the band's segmented look comes from the host (DESIGN.md §7.2).
function SideLink({ item, dot }: { item: NavItem; dot: boolean }) {
  const { pathname } = useLocation();
  return (
    <Link to={item.to} prefetch="intent" aria-current={tabIsActive(item, pathname) ? "page" : undefined} className="gap-1.5">
      {item.label}
      {dot && item.changelog && <span className="size-1.5 shrink-0 rounded-full bg-accent" aria-label="有新的更新" />}
    </Link>
  );
}

export function Sidebar({ changelogVersion }: { changelogVersion: string | null }) {
  const dot = useChangelogDot(changelogVersion);
  const primaryItems = SIDEBAR.filter((section) => section.title !== "更多").flatMap((section) => section.items);
  const trailingItems = SIDEBAR.filter((section) => section.title === "更多").flatMap((section) => section.items);
  return (
    <header data-window-drag data-vora-band className="justify-between gap-4 px-5 lg:pl-[max(1.25rem,var(--dsh-frame-leading-clearance,0px))]">
      <div className="flex min-w-0 items-center gap-3">
        <h1 data-vora-band-title>{SITE.name}</h1>
        <div className="hidden min-w-0 lg:block">
          <nav data-vora-band-tabs className="no-scrollbar max-w-full overflow-x-auto" aria-label="主导航">
            {primaryItems.map((item) => (
              <SideLink key={item.to} item={item} dot={dot} />
            ))}
          </nav>
        </div>
      </div>
      <div className="hidden items-center gap-1 lg:flex">
        {trailingItems.map((item) => (
          <Link key={item.to} to={item.to} prefetch="intent" className={buttonClass("ghost", "sm")}>
            {item.label}
          </Link>
        ))}
      </div>
    </header>
  );
}
