import { refreshReader } from "./lib/local-state";
import { Toaster } from "./features/admin/toast";
import { useEffect } from "react";
import {
  Outlet,
  useLocation,
  useNavigation,
  useRouteError,
  Link,
} from "react-router";
import { Sidebar } from "./components/shell/Sidebar";
import { MobileTabBar } from "./components/shell/MobileTabBar";
import { BackToTop, NavigationProgress } from "./components/shell/Chrome";
import { useHydratedFlag } from "./lib/hydration";
import { useNewsPortal } from "./bridge";
export const loader = async () => {
  await refreshReader();
  return { changelogVersion: null };
};
export default function App() {
  useHydratedFlag();
  const { pathname } = useLocation(),
    navigation = useNavigation(),
    root = useNewsPortal();
  useEffect(() => {
    root?.querySelector(".news-scroll")?.scrollTo({ top: 0 });
  }, [pathname, root]);
  if (pathname.startsWith("/admin")) return <Outlet />;
  return (
    <div className="flex h-full flex-col">
      <NavigationProgress active={navigation.state === "loading"} />
      <a
        href="#news-main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[70]"
      >
        跳到正文
      </a>
      <Sidebar changelogVersion={null} />
      <main
        id="news-main"
        data-vora-stage-panel
        className="news-scroll min-h-0 min-w-0 flex-1 pb-[calc(72px+env(safe-area-inset-bottom))] lg:px-6 lg:pb-[56px] lg:pt-5"
      >
        <div className="mx-auto w-full max-w-[640px] px-4 lg:max-w-[var(--page-max-wide)] lg:px-0">
          <Outlet />
        </div>
      </main>
      <MobileTabBar changelogVersion={null} />
      <BackToTop />
      <Toaster />
    </div>
  );
}
export function ErrorBoundary() {
  const error = useRouteError();
  return (
    <div className="mx-auto max-w-lg p-8 text-ink">
      <h1 className="text-xl font-semibold">暂时无法加载</h1>
      <p className="my-4 text-ink-3">
        {error instanceof Error ? error.message : "读取失败，请重试。"}
      </p>
      <Link to="/all" className="text-link">
        返回全部动态
      </Link>
    </div>
  );
}
