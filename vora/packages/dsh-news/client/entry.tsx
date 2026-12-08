import { useEffect, useMemo, useRef, useState, createElement } from "react";
import {
  createMemoryRouter,
  RouterProvider,
  useLoaderData,
  redirect,
} from "react-router";
import App, { ErrorBoundary, loader as rootLoader } from "./root";
import * as Home from "./routes/home";
import * as All from "./routes/all";
import * as Item from "./routes/item";
import * as Original from "./routes/item-original";
import * as Hot from "./routes/hot";
import * as Story from "./routes/story";
import * as Topics from "./routes/topics";
import * as Topic from "./routes/topic";
import * as Report from "./routes/report-latest";
import * as ReportDetail from "./routes/report-detail";
import * as Archive from "./routes/daily-archive";
import * as Starred from "./routes/starred";
import * as More from "./routes/more";
import * as Admin from "./routes/admin/layout";
import * as Sources from "./routes/admin/sources";
import * as Source from "./routes/admin/source";
import * as SourceNew from "./routes/admin/source-new";
import * as Content from "./routes/admin/content";
import * as Audit from "./routes/admin/audit";
import {
  ImportContent,
  importLoader,
  GenerateReport,
  Models,
  modelLoader,
  Prompts,
  promptLoader,
  Runs,
  runsLoader,
  Diagnose,
  detailLoader,
  Evaluations,
  evaluationLoader,
} from "./routes/admin/dsh";
import { Tooltip } from "radix-ui";
import { connect, NewsPortal, rpc } from "./bridge";
import css from "./app.css";
function route(path: string, module: any) {
  return {
    path,
    loader: module.loader,
    Component: () =>
      createElement(module.default, { loaderData: useLoaderData() }),
    ErrorBoundary,
  };
}
function createRouter() {
  const routes = [
    {
      id: "root",
      HydrateFallback: () => (
        <div className="p-6 text-ink-3">正在加载资讯…</div>
      ),
      Component: App,
      loader: rootLoader,
      ErrorBoundary,
      children: [
        route("/", Home),
        route("/all", All),
        route("/items/:id", Item),
        route("/items/:id/original", Original),
        route("/hot", Hot),
        route("/story/:publicId", Story),
        route("/topics", Topics),
        route("/topics/:slug", Topic),
        route("/topics/:slug/page/:page", Topic),
        route("/starred", Starred),
        route("/more", More),
        ...["daily", "weekly", "monthly"].flatMap((kind) => [
          route("/" + kind, Report),
          route("/" + kind + "/:key", ReportDetail),
        ]),
        route("/daily/archive", Archive),
        {
          ...route("/admin", Admin),
          id: "admin-layout",
          children: [
            { index: true, loader: () => redirect("/admin/sources") },
            route("sources", Sources),
            route("sources/new", SourceNew),
            route("sources/:id", Source),
            route("content", Content),
            { path: "import", loader: importLoader, Component: ImportContent },
            { path: "reports", Component: GenerateReport },
            { path: "content/:id", loader: detailLoader, Component: Diagnose },
            { path: "runs", loader: runsLoader, Component: Runs },
            { path: "models", loader: modelLoader, Component: Models },
            { path: "prompts", loader: promptLoader, Component: Prompts },
            {
              path: "selectbench",
              loader: evaluationLoader,
              Component: Evaluations,
            },
            route("audit", Audit),
          ],
        },
      ],
    },
  ];
  let initial = "/";
  try {
    initial = sessionStorage.getItem("dsh-news-route") ?? "/";
  } catch {}
  return createMemoryRouter(routes, { initialEntries: [initial] });
}
function NewsApp({ watchChanges, active = true }: any) {
  const ref = useRef<HTMLDivElement>(null),
    [portal, setPortal] = useState<HTMLElement | null>(null),
    [theme, setTheme] = useState("light"),
    router = useMemo(createRouter, []);
  useEffect(() => {
    setPortal(ref.current);
    const sync = () => {
      if (!ref.current) return;
      const bg = getComputedStyle(ref.current)
        .getPropertyValue("--dsw-alias-bg-base")
        .trim();
      const hex = /^#([\da-f]{6})$/i.exec(bg)?.[1];
      setTheme(
        hex &&
          parseInt(hex.slice(0, 2), 16) +
            parseInt(hex.slice(2, 4), 16) +
            parseInt(hex.slice(4, 6), 16) <
            384
          ? "dark"
          : "light",
      );
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true });
    const stop = router.subscribe((state) => {
      try {
        sessionStorage.setItem(
          "dsh-news-route",
          state.location.pathname + state.location.search,
        );
      } catch {}
    });
    return () => {
      observer.disconnect();
      stop();
      router.dispose();
    };
  }, [router]);
  useEffect(
    () =>
      active
        ? watchChanges?.({
            readVersion: async (signal: AbortSignal) =>
              (await rpc("changes/version", {}, signal)).cursor,
            refresh: async () => {
              router.revalidate();
            },
          })
        : undefined,
    [active, watchChanges, router],
  );
  return (
    <section ref={ref} className="dsh-news-root" data-theme={theme}>
      <NewsPortal.Provider value={portal}>
        {/* Narrow layouts have no top bar, so the frame keeps the macOS window-chrome band clear above the scroller;
            wide layouts clear it horizontally in their top bars. The frame is the size container the pages measure. */}
        <div className="news-frame max-lg:pt-[var(--dsh-frame-top-clearance,0px)]">
          <div className="news-scroll">
            <Tooltip.Provider delayDuration={400}>
              <RouterProvider router={router} />
            </Tooltip.Provider>
          </div>
        </div>
      </NewsPortal.Provider>
    </section>
  );
}
export function Icon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
    >
      <path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h4" />
    </svg>
  );
}
export function apply(ctx: any) {
  ctx.inject(["assistantApps", "connection"], (scope: any) => {
    const call = async (
      method: string,
      payload: any = {},
      signal: AbortSignal = AbortSignal.timeout(30000),
    ) => {
      const result = await scope.connection.rpc.call(
        "/dsh-news",
        method,
        payload,
        signal,
      );
      if (result?.ok) return result.value;
      throw Error(result?.error?.message ?? "资讯请求失败");
    };
    scope.effect(() => connect(call));
    scope.effect(() => {
      const style = document.createElement("style");
      style.dataset.pluginCss = "@dsh-plugins/dsh-news";
      style.textContent = css;
      document.head.appendChild(style);
      return () => style.remove();
    });
    scope.effect(() =>
      scope.assistantApps.register({
        id: "dsh-news",
        label: "资讯热点",
        order: 40,
        icon: Icon,
        component: (props: any) => (
          <NewsApp {...props} watchChanges={scope.assistantApps.watchChanges} />
        ),
        companionConversation: true,
      }),
    );
  });
}
