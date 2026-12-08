import { useEffect, useState } from "react";
import { Link, useLoaderData, useRevalidator } from "react-router";
import { rpc } from "../../bridge";
import {
  AdminPage,
  Card,
  Field,
  Input,
  Textarea,
  Select,
  Button,
  DataTable,
  Badge,
  Json,
  ReasonDialog,
  Stat,
  Time,
  Toggle,
} from "../../features/admin/ui";
import { toast } from "../../features/admin/toast";
function useCommand() {
  const [busy, setBusy] = useState(false),
    refresh = useRevalidator();
  return {
    busy,
    run: async (method: string, payload: any) => {
      setBusy(true);
      try {
        const result = await rpc(method, payload);
        refresh.revalidate();
        return result;
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e), "error");
        return null;
      } finally {
        setBusy(false);
      }
    },
  };
}
export async function modelLoader() {
  return {
    settings: await rpc("settings/get"),
    models: await rpc("models/list"),
  };
}
export function Models() {
  const { settings, models } = useLoaderData() as any,
    [saved, setSaved] = useState(settings),
    [patch, setPatch] = useState<any>({}),
    { run, busy } = useCommand();
  const values = { ...saved.values, ...patch },
    change = (key: string, value: any) =>
      setPatch((p: any) => ({ ...p, [key]: value }));
  return (
    <AdminPage
      title="模型与设置"
      subtitle="默认跟随主会话，无需另外填写 API key。修改只影响后续调用。"
      actions={
        <Button
          tone="primary"
          busy={busy}
          disabled={!Object.keys(patch).length}
          onClick={async () => {
            const result = await run("settings/save", {
              revision: saved.revision,
              patch,
            });
            if (result) {
              setSaved(result);
              setPatch({});
              toast("设置已保存", "ok");
            }
          }}
        >
          保存设置
        </Button>
      }
    >
      <div className="space-y-5">
        {[...new Set(saved.fields.map((f: any) => f.group))].map(
          (group: any) => (
            <Card key={group} title={group}>
              <div className="grid gap-5 sm:grid-cols-2">
                {saved.fields
                  .filter((f: any) => f.group === group)
                  .map((f: any) => {
                    const options =
                      f.key === "provider"
                        ? models.map((p: any) => ({
                            value: p.id,
                            label: p.name ?? p.id,
                          }))
                        : f.key === "model"
                          ? (
                              models.find((p: any) => p.id === values.provider)
                                ?.models ?? []
                            ).map((m: any) => ({
                              value: m.id,
                              label: m.name ?? m.id,
                            }))
                          : f.options;
                    return (
                      <Field key={f.key} label={f.label} hint={f.description}>
                        <span className="block">
                          {f.type === "boolean" ? (
                            <Toggle
                              aria-label={f.label}
                              checked={Boolean(values[f.key])}
                              onCheckedChange={(checked) => change(f.key, checked)}
                            />
                          ) : options ? (
                            <Select
                              aria-label={f.label}
                              value={String(values[f.key] ?? "")}
                              onChange={(e) => change(f.key, e.target.value)}
                            >
                              <option value="">请选择</option>
                              {options.map((o: any) => (
                                <option key={o.value ?? o} value={o.value ?? o}>
                                  {o.label ?? o}
                                </option>
                              ))}
                            </Select>
                          ) : f.key === "stageModels" ? (
                            <Textarea
                              aria-label={f.label}
                              className="font-mono"
                              rows={6}
                              value={values[f.key] ?? "{}"}
                              onChange={(e) => change(f.key, e.target.value)}
                            />
                          ) : (
                            <Input
                              aria-label={f.label}
                              type={
                                f.type === "secret"
                                  ? "password"
                                  : f.type === "number"
                                    ? "number"
                                    : "text"
                              }
                              autoComplete={
                                f.type === "secret" ? "new-password" : undefined
                              }
                              placeholder={
                                f.type === "secret" &&
                                saved.values[f.key]?.configured
                                  ? "已配置；留空不修改"
                                  : ""
                              }
                              value={
                                f.type === "secret"
                                  ? (patch[f.key] ?? "")
                                  : (values[f.key] ?? "")
                              }
                              onChange={(e) =>
                                change(
                                  f.key,
                                  f.type === "number"
                                    ? Number(e.target.value)
                                    : e.target.value,
                                )
                              }
                            />
                          )}
                        </span>
                      </Field>
                    );
                  })}
              </div>
            </Card>
          ),
        )}
      </div>
    </AdminPage>
  );
}
export async function promptLoader() {
  return {
    pipeline: await rpc("pipeline/get"),
    preview: await rpc("context/preview"),
  };
}
export function Prompts() {
  const { pipeline, preview } = useLoaderData() as any,
    [key, setKey] = useState(pipeline.rules[0]?.key ?? ""),
    row = pipeline.rules.find((r: any) => r.key === key),
    [text, setText] = useState(row?.text ?? ""),
    [purpose, setPurpose] = useState(""),
    [sent, setSent] = useState(preview.sent),
    { run, busy } = useCommand();
  useEffect(() => setText(row?.text ?? ""), [key, pipeline.revision]);
  return (
    <AdminPage
      title="流程与提示词"
      subtitle="采集 → 预筛 → 两次独立评分与结构化 → 写作 → 归组复核 → 综述、翻译与报告"
    >
      <div className="mb-5 grid grid-cols-3 gap-3">
        <Stat label="T1 精选门槛" value="60" />
        <Stat label="T1.5 精选门槛" value="65" />
        <Stat label="T2 精选门槛" value="76" />
      </div>
      <div className="space-y-5">
        <Card
          title="默认规则"
          right={
            <span className="font-mono">{row?.revision.slice(0, 12)}</span>
          }
        >
          <div className="mb-4">
            <Select
              aria-label="提示词"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            >
              {pipeline.rules.map((r: any) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                  {r.overridden ? " · 已覆盖" : ""}
                </option>
              ))}
            </Select>
          </div>
          <Textarea
            aria-label="提示词正文"
            rows={18}
            className="font-mono !text-[12px]"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="mt-4 flex justify-end gap-2">
            <Button
              busy={busy}
              onClick={() =>
                run("prompts/save", {
                  revision: pipeline.revision,
                  patch: { [key]: "" },
                })
              }
            >
              恢复默认
            </Button>
            <Button
              tone="primary"
              busy={busy}
              onClick={() =>
                run("prompts/save", {
                  revision: pipeline.revision,
                  patch: { [key]: text },
                })
              }
            >
              保存提示词
            </Button>
          </div>
        </Card>
        <Card title="最近实际请求">
          <Select
            aria-label="处理阶段"
            value={purpose}
            onChange={async (e) => {
              setPurpose(e.target.value);
              try {
                setSent(
                  (
                    await rpc(
                      "context/preview",
                      e.target.value ? { purpose: e.target.value } : {},
                    )
                  ).sent,
                );
              } catch (e) {
                toast(String(e), "error");
              }
            }}
          >
            <option value="">最近一次</option>
            {preview.purposes.map((p: string) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>
          <div className="mt-4">
            <Json value={sent ?? "尚无模型调用"} collapsed={false} />
          </div>
        </Card>
        <Card title="开源来源">
          <Json value={pipeline.provenance} />
        </Card>
      </div>
    </AdminPage>
  );
}
export async function runsLoader() {
  return rpc("runs/list");
}
export function Runs() {
  const data = useLoaderData() as any,
    refresh = useRevalidator(),
    { run, busy } = useCommand(),
    [receipt, setReceipt] = useState<any>(null);
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") refresh.revalidate();
    }, 20000);
    return () => clearInterval(id);
  }, [refresh]);
  return (
    <AdminPage
      title="运行记录"
      subtitle="关闭页面不会停止后台任务。结果未知的请求需要核对回执，重试可能重复计费。"
    >
      <div className="space-y-5">
        <Card title="持久任务" pad={false}>
          <DataTable
            rows={data.jobs}
            rowKey={(r: any) => r.id}
            columns={[
              { key: "kind", label: "阶段", render: (r: any) => r.kind },
              {
                key: "status",
                label: "状态",
                render: (r: any) => <Badge>{r.status}</Badge>,
              },
              {
                key: "error",
                label: "结果",
                render: (r: any) => (
                  <>
                    {r.error && <p className="text-error-ink">{r.error}</p>}
                    {r.result && <Json value={r.result} />}
                  </>
                ),
              },
              {
                key: "created_at",
                label: "创建时间",
                render: (r: any) => (
                  <Time at={new Date(r.created_at).toISOString()} />
                ),
              },
              {
                key: "action",
                label: "操作",
                render: (r: any) =>
                  ["failed", "waiting"].includes(r.status) ? (
                    <Button
                      size="sm"
                      busy={busy}
                      onClick={() => run("tasks/retry", { taskId: r.id })}
                    >
                      重试
                    </Button>
                  ) : null,
              },
            ]}
          />
        </Card>
        <Card title="调用回执" pad={false}>
          <DataTable
            rows={data.receipts}
            rowKey={(r: any) => r.id}
            columns={[
              { key: "id", label: "ID", render: (r: any) => r.id },
              { key: "purpose", label: "阶段", render: (r: any) => r.purpose },
              {
                key: "model",
                label: "模型",
                render: (r: any) => (
                  <span className="break-all">{r.model}</span>
                ),
              },
              {
                key: "status",
                label: "状态",
                render: (r: any) => <Badge>{r.status}</Badge>,
              },
              { key: "error", label: "错误", render: (r: any) => r.error },
              {
                key: "action",
                label: "操作",
                render: (r: any) =>
                  r.status === "unknown" ? (
                    <Button size="sm" onClick={() => setReceipt(r)}>
                      核对并重试
                    </Button>
                  ) : null,
              },
            ]}
          />
        </Card>
      </div>
      <ReasonDialog
        open={!!receipt}
        title="重试结果未知的请求"
        description="供应商可能已处理并计费。重试可能再次计费。"
        danger
        busy={busy}
        onClose={() => setReceipt(null)}
        onSubmit={async () =>
          !!(await run("receipt/retry", {
            id: receipt.id,
            possibleDuplicateCharge: true,
          }))
        }
      />
    </AdminPage>
  );
}
export async function detailLoader({ params }: any) {
  return rpc("content/diagnose", { id: params.id });
}
export function Diagnose() {
  const a = useLoaderData() as any,
    { run, busy } = useCommand(),
    [fact, setFact] = useState(""),
    [confirm, setConfirm] = useState<string | null>(null);
  return (
    <AdminPage
      title={a.output?.titleZh ?? a.originalTitle}
      subtitle={a.id}
      actions={
        <>
          <Button onClick={() => setConfirm("content/reprocess")}>
            重新处理
          </Button>
          <Button onClick={() => setConfirm("group/reprocess")}>
            归组复核
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <Card title="处理状态">
          <div className="mb-3 flex gap-2">
            <Badge>{a.state}</Badge>
            <Link className="text-link" to={`/admin/sources/${a.source_id}`}>
              {a.source.name}
            </Link>
            <a
              className="text-link"
              href={a.url}
              target="_blank"
              rel="noreferrer"
            >
              原文 ↗
            </a>
          </div>
          {a.error && <p className="text-error-ink">{a.error}</p>}
          <Json value={a.output} collapsed={false} />
        </Card>
        <Card title="人工归组">
          <div className="flex flex-wrap gap-3">
            <Input
              aria-label="目标事实 ID"
              className="max-w-xs"
              placeholder="目标事实 ID"
              value={fact}
              onChange={(e) => setFact(e.target.value)}
            />
            <Button
              busy={busy}
              disabled={!/^\d+$/.test(fact)}
              onClick={() =>
                run("group/manual", { id: a.id, factId: Number(fact) })
              }
            >
              归入事实
            </Button>
            <Button
              busy={busy}
              onClick={() => run("group/manual", { id: a.id, factId: null })}
            >
              保持独立
            </Button>
          </div>
        </Card>
        <Card title="回执">
          <Json value={a.receipts} collapsed={false} />
        </Card>
        <Card title="采集原文">
          <Json
            value={{
              title: a.originalTitle,
              body: a.bodyText,
              revision: a.revision,
              source: a.source.name,
            }}
          />
        </Card>
      </div>
      <ReasonDialog
        open={!!confirm}
        title="重新处理内容"
        description="这会发起新的模型调用，可能产生费用。已有回执会保留。"
        busy={busy}
        onClose={() => setConfirm(null)}
        onSubmit={async () => !!(await run(confirm!, { id: a.id }))}
      />
    </AdminPage>
  );
}
export async function evaluationLoader() {
  return rpc("evaluations/list");
}
export function Evaluations() {
  const rows = useLoaderData() as any[],
    [name, setName] = useState(""),
    [samples, setSamples] = useState("[]"),
    { run, busy } = useCommand();
  return (
    <AdminPage
      title="精选评测"
      subtitle="对已采集内容运行独立评分，与人工标注比较。每次执行会产生新的模型调用。"
    >
      <div className="space-y-5">
        <Card title="新建评测">
          <div className="grid gap-4">
            <Field label="名称">
              <Input
                aria-label="评测名称"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field
              label="样本"
              hint={
                'JSON 数组：[{"id":"内容 ID","selected":true}]；最多 30 条。'
              }
            >
              <Textarea
                aria-label="评测样本"
                className="font-mono"
                rows={6}
                value={samples}
                onChange={(e) => setSamples(e.target.value)}
              />
            </Field>
            <div>
              <Button
                tone="primary"
                busy={busy}
                disabled={!name.trim()}
                onClick={async () => {
                  try {
                    await run("evaluations/create", {
                      name,
                      items: JSON.parse(samples),
                    });
                  } catch (e) {
                    toast("样本不是合法 JSON", "error");
                  }
                }}
              >
                发起评测
              </Button>
            </div>
          </div>
        </Card>
        {rows.map((r) => (
          <Card
            key={r.id}
            title={r.data.name}
            right={<Badge>{r.status}</Badge>}
          >
            <Json value={r.data} collapsed={false} />
          </Card>
        ))}
      </div>
    </AdminPage>
  );
}

export async function importLoader() {
  return (await rpc("sources/list")).filter((s: any) => s.kind === "external");
}
export function ImportContent() {
  const sources = useLoaderData() as any[],
    [sourceId, setSource] = useState(sources[0]?.id ?? ""),
    [items, setItems] = useState("[]"),
    [result, setResult] = useState<any>(null),
    { run, busy } = useCommand();
  return (
    <AdminPage
      title="内容导入"
      subtitle="导入后进入正常 AI 处理流程，会使用当前模型配置。"
    >
      <Card title="导入内容">
        <div className="space-y-4">
          <Field label="导入信源">
            <Select
              value={sourceId}
              onChange={(e) => setSource(e.target.value)}
            >
              <option value="">选择 external 信源</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          {!sources.length && (
            <Link className="text-link" to="/admin/sources/new">
              新建 external 信源 →
            </Link>
          )}
          <Field
            label="内容 JSON"
            hint={
              "1–100 条；每条包含 title、url 和 bodyText，可附 publishedAt。"
            }
          >
            <Textarea
              rows={12}
              className="font-mono"
              value={items}
              onChange={(e) => setItems(e.target.value)}
            />
          </Field>
          <Button
            tone="primary"
            busy={busy}
            disabled={!sourceId}
            onClick={async () => {
              let parsed;
              try {
                parsed = JSON.parse(items);
              } catch {
                toast("内容不是合法 JSON", "error");
                return;
              }
              setResult(
                await run("content/import", { sourceId, items: parsed }),
              );
            }}
          >
            导入并处理
          </Button>
          {result && <Json value={result} collapsed={false} />}
        </div>
      </Card>
    </AdminPage>
  );
}
export function GenerateReport() {
  const [kind, setKind] = useState("daily"),
    [key, setKey] = useState(""),
    [result, setResult] = useState<any>(null),
    { run, busy } = useCommand();
  return (
    <AdminPage
      title="报告管理"
      subtitle="自动发布：北京时间日报 08:00、周一周报 10:00、每月 1 日月报 10:30。"
    >
      <Card title="生成指定刊期">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="类型">
            <Select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setKey("");
              }}
            >
              <option value="daily">日报</option>
              <option value="weekly">周报</option>
              <option value="monthly">月报</option>
            </Select>
          </Field>
          <Field
            label="刊期"
            hint={
              kind === "daily"
                ? "YYYY-MM-DD"
                : kind === "weekly"
                  ? "YYYY-Www（ISO 周）"
                  : "YYYY-MM"
            }
          >
            <Input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder={
                kind === "daily"
                  ? "2026-09-29"
                  : kind === "weekly"
                    ? "2026-W40"
                    : "2026-09"
              }
            />
          </Field>
        </div>
        <p className="my-4 text-[13px] text-ink-3">
          发起后由后台生成，可能产生模型调用费用。
        </p>
        <Button
          tone="primary"
          busy={busy}
          disabled={!key}
          onClick={async () =>
            setResult(await run("reports/generate", { kind, key }))
          }
        >
          发起生成
        </Button>
        {result && (
          <div className="mt-4">
            <Json value={result} collapsed={false} />
            <Link className="text-link" to="/admin/runs">
              查看运行记录 →
            </Link>
          </div>
        )}
      </Card>
    </AdminPage>
  );
}
