import { useState } from "react";
import { useRevalidator } from "react-router";
import { rpc } from "../../bridge";
import { toast } from "./toast";
export function useAdminAction() {
  const revalidator = useRevalidator(),
    [pending, setPending] = useState<string | null>(null);
  const run = async <T = any>(
    method: string,
    path: string,
    body: any = {},
    opts: any = {},
  ): Promise<T | null> => {
    setPending(opts.label ?? path);
    try {
      let result: any;
      const match =
        /^\/api\/admin\/sources\/([^/]+)(?:\/(preview|fetch))?$/.exec(path);
      if (path === "/api/admin/sources" && method === "POST") {
        const saved = await rpc("sources/save", {
          source: { ...body, enabled: true },
        });
        result = { created: true, source: saved };
      } else if (match || path === "/api/admin/sources/preview") {
        const rows = await rpc("sources/list"),
          id = match?.[1],
          source =
            id && id !== "preview"
              ? rows.find((s: any) => s.id === decodeURIComponent(id))
              : null;
        if (path.endsWith("/preview")) {
          const draft = source ?? {
            ...body,
            name: body.id ?? "预览",
            tier: "T2",
            enabled: true,
            participation_mode: "editorial",
            interval_minutes: 30,
          };
          const job = await rpc("sources/probe", { source: draft });
          toast("试抓任务已创建，可在运行记录查看", "ok");
          result = { taskId: job.taskId };
        } else if (match?.[2] === "fetch")
          result = await rpc("sources/collect", { sourceId: source.id });
        else if (source && method === "PATCH")
          result = await rpc("sources/save", {
            source: { ...source, ...body.patch },
            revision: body.version,
          });
        else throw Error("不支持的信源操作");
      } else throw Error("不支持的管理操作");
      if (opts.success) toast(opts.success, "ok");
      if (opts.revalidate !== false) revalidator.revalidate();
      return result;
    } catch (error) {
      toast(error instanceof Error ? error.message : String(error), "error");
      return null;
    } finally {
      setPending(null);
    }
  };
  return { run, pending, busy: pending !== null };
}
