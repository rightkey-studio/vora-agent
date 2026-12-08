import { useEffect, useState } from "react";
import { Link } from "react-router";
import { rpc } from "../../bridge";
import { Card, Empty } from "./ui";
import { bj } from "./format";
export function ProbeResult({
  taskId,
  onClose,
}: {
  taskId?: string;
  onClose?: () => void;
}) {
  const [job, setJob] = useState<any>(null),
    [error, setError] = useState("");
  useEffect(() => {
    setJob(null);
    setError("");
    if (!taskId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const value = await rpc("tasks/get", { taskId }, controller.signal);
        if (controller.signal.aborted) return;
        setJob(value);
        if (!["completed", "failed", "waiting"].includes(value.status))
          timer = setTimeout(poll, 2000);
      } catch (e) {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : String(e));
      }
    };
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [taskId]);
  const items = job?.result?.candidates ?? [];
  return (
    <Card
      title={
        job?.status === "completed"
          ? `预览：${job.result.found} 条（未入库）`
          : "试抓预览"
      }
      right={onClose && <button onClick={onClose}>收起</button>}
    >
      {!taskId ? (
        <Empty>填好配置后点“预览抓取”，结果在这里显示，不写入资讯库。</Empty>
      ) : error ? (
        <p className="text-error-ink">{error}</p>
      ) : job?.status === "completed" ? (
        items.length ? (
          <ul className="space-y-3">
            {items.map((i: any) => (
              <li key={i.url} className="text-[13px]">
                <a
                  href={i.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-ink hover:text-link"
                >
                  {i.title}
                </a>
                <div className="text-[12px] text-ink-4">
                  {i.publishedAt ? bj(i.publishedAt, true) : "无发布时间"}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>没有抓到条目。检查地址、选择器或登录要求。</Empty>
        )
      ) : (
        <Empty>
          {job?.error ?? "试抓任务在后台运行，完成后自动显示结果。"}
          <Link to="/admin/runs" className="ml-2 text-link">
            运行记录 →
          </Link>
        </Empty>
      )}
    </Card>
  );
}
