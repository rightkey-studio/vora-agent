// Shared admin building blocks: page frame, cards, stats, badges, tables, buttons, fields and a
// reason dialog (manual changes always carry a reason for the audit log).
import { Dialog } from "radix-ui";
import { cloneElement, forwardRef, isValidElement, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { useNewsPortal } from "../../bridge";
import { Button as BaseButton, buttonClass, type ButtonVariant } from "../../components/ui/Controls";
import { IconClose } from "../../components/icons";
import { ago, bj } from "./format";

export function AdminPage({ title, subtitle, actions, children }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[1320px] px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-tight text-ink sm:text-[24px]">{title}</h1>
          {subtitle && <p className="mt-1 text-[13.5px] leading-relaxed text-ink-3">{subtitle}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Card({ title, right, children, className = "", pad = true }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={`rounded-panel bg-surface ring-1 ring-line ${className}`}>
      {(title || right) && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="text-[14px] font-semibold text-ink">{title}</h2>
          {right && <div className="flex items-center gap-2 text-[12.5px] text-ink-3">{right}</div>}
        </div>
      )}
      <div className={pad ? "p-4" : ""}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: ReactNode; value: ReactNode; hint?: ReactNode; tone?: "ok" | "warn" | "bad" }) {
  const color = tone === "bad" ? "text-error-ink" : tone === "warn" ? "text-warn-ink" : tone === "ok" ? "text-ok-ink" : "text-ink";
  return (
    <div className="rounded-panel bg-surface px-4 py-3.5 ring-1 ring-line">
      <div className="text-[12.5px] text-ink-3">{label}</div>
      <div className={`num mt-1 text-[22px] font-semibold tracking-tight ${color}`}>{value}</div>
      {hint && <div className="mt-0.5 text-[12px] text-ink-4">{hint}</div>}
    </div>
  );
}

type Tone = "ok" | "warn" | "bad" | "muted" | "accent" | "info";
const TONES: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok-ink ring-ok/40",
  warn: "bg-warn-soft text-warn-ink ring-warn/40",
  bad: "bg-error-soft text-error-ink ring-error/30",
  muted: "bg-bg-sunk text-ink-3 ring-line",
  accent: "text-ink-3 ring-line",
  info: "bg-surface-2 text-ink-2 ring-line-strong",
};

export function Badge({ tone = "muted", children, title }: { tone?: Tone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-medium ring-1 ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Dot({ tone }: { tone: Tone }) {
  const c = tone === "ok" ? "bg-ok" : tone === "warn" ? "bg-warn" : tone === "bad" ? "bg-error" : tone === "accent" ? "bg-accent" : "bg-ink-4";
  return (
    <span className={`inline-flex size-2 shrink-0 rounded-full ${c}`} />
  );
}

export function healthTone(h: string | null | undefined): Tone {
  return h === "ok" ? "ok" : (h === "degraded" || h === "unconfigured") ? "warn" : h === "failing" ? "bad" : "muted";
}

export function Time({ at, title }: { at: string | null | undefined; title?: string }) {
  if (!at) return <span className="text-ink-4">—</span>;
  return (
    <time dateTime={String(at)} title={title ?? bj(at, true)} className="num whitespace-nowrap" suppressHydrationWarning>
      {ago(at)}
    </time>
  );
}

export interface Column<T> {
  key: string;
  label: ReactNode;
  render: (row: T) => ReactNode;
  className?: string;
  align?: "right";
}

export function DataTable<T>({ rows, columns, rowKey, empty = "暂无数据", onRowClick, dense }: { rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string | number; empty?: ReactNode; onRowClick?: (r: T) => void; dense?: boolean }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
        <thead>
          <tr className="border-b border-line text-[12px] text-ink-3">
            {columns.map((c) => (
              <th key={c.key} className={`whitespace-nowrap px-3 py-2 font-medium ${c.align === "right" ? "text-right" : ""} ${c.className ?? ""}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={rowKey(r)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={`border-b border-line/70 last:border-0 ${onRowClick ? "cursor-pointer transition-colors hover:bg-hover" : ""}`}
            >
              {columns.map((c) => (
                <td key={c.key} className={`${dense ? "py-1.5" : "py-2.5"} px-3 align-top text-ink-2 ${c.align === "right" ? "num text-right" : ""} ${c.className ?? ""}`}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-4 py-10 text-center text-[13px] text-ink-4">{children}</div>;
}

type ButtonTone = "primary" | "secondary" | "danger" | "ghost";
const VARIANT: Record<ButtonTone, ButtonVariant> = { primary: "primary", secondary: "secondary", danger: "danger", ghost: "ghost" };

export function Button({
  tone = "secondary",
  size = "md",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: ButtonTone; size?: "sm" | "md"; busy?: boolean }) {
  return <BaseButton variant={VARIANT[tone]} size={size === "sm" ? "sm" : "lg"} {...rest} />;
}

export function ButtonLink({ to, children, tone = "secondary", size = "md" }: { to: string; children: ReactNode; tone?: ButtonTone; size?: "sm" | "md" }) {
  return (
    <Link to={to} className={buttonClass(VARIANT[tone], size === "sm" ? "sm" : "lg")}>
      {children}
    </Link>
  );
}

// DESIGN §6.2: solid card fill and the control outline; focus only turns the outline muted (U-034),
// an invalid value keeps the error outline. Single lines are pills, multi-line text never is.
const FIELD = "w-full border border-line-strong bg-field text-[13px] text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-4 focus-visible:border-ink-3 focus-visible:outline-none aria-invalid:border-error disabled:opacity-40";
const INPUT = `${FIELD} h-9 rounded-action px-3.5`;
const TEXTAREA = `${FIELD} min-h-[84px] resize-y rounded-control px-3.5 py-2 leading-relaxed`;

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 block text-[12.5px] font-medium text-ink-2">{label}</span>
      <span className="[&>*]:w-full">{isValidElement(children) ? cloneElement(children as React.ReactElement<{id?: string}>, {id}) : children}</span>
      {hint && <span className="mt-1 block text-[12px] text-ink-4">{hint}</span>}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, React.ComponentProps<"input">>(function Input(props, ref) {
  return <input ref={ref} {...props} className={`${INPUT} ${props.className ?? ""}`} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.ComponentProps<"textarea">>(function Textarea(props, ref) {
  return <textarea ref={ref} {...props} className={`${TEXTAREA} ${props.className ?? ""}`} />;
});

export { Select } from '../../components/ui/Select';
export { Toggle } from '../../components/ui/Controls';

/** Link-based filter chips bound to one query parameter. */
export function FilterChips({ param, options }: { param: string; options: Array<{ value: string; label: ReactNode; count?: number }> }) {
  const [sp] = useSearchParams();
  const current = sp.get(param) ?? "";
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const next = new URLSearchParams(sp);
        if (o.value) next.set(param, o.value);
        else next.delete(param);
        next.delete("page");
        const active = current === o.value;
        return (
          <Link
            key={o.value || "all"}
            to={`?${next}`}
            preventScrollReset
            aria-current={active ? "true" : undefined}
            className={`inline-flex h-7 items-center gap-1.5 rounded-action border px-3 text-[12px] font-medium transition-colors duration-150 ${active ? "border-transparent bg-selected text-ink" : "border-line-strong text-ink-2 hover:bg-hover hover:text-ink"}`}
          >
            {o.label}
            {o.count !== undefined && <span className="num text-[11px] font-normal text-ink-4">{o.count}</span>}
          </Link>
        );
      })}
    </div>
  );
}

export function Pager({ page, hasMore }: { page: number; hasMore: boolean }) {
  const [sp] = useSearchParams();
  const to = (p: number) => {
    const next = new URLSearchParams(sp);
    if (p > 1) next.set("page", String(p));
    else next.delete("page");
    return `?${next}`;
  };
  if (page <= 1 && !hasMore) return null;
  return (
    <div className="mt-4 flex items-center justify-center gap-2 text-[13px]">
      {page > 1 && <ButtonLink to={to(page - 1)} size="sm">上一页</ButtonLink>}
      <span className="num px-2 text-ink-3">第 {page} 页</span>
      {hasMore && <ButtonLink to={to(page + 1)} size="sm">下一页</ButtonLink>}
    </div>
  );
}

export function Json({ value, collapsed = true, label = "原始数据" }: { value: unknown; collapsed?: boolean; label?: string }) {
  const [open, setOpen] = useState(!collapsed);
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)} className="group rounded-card bg-bg-sunk ring-1 ring-line">
      <summary className="cursor-pointer select-none px-3 py-1.5 text-[12px] text-ink-3 hover:text-ink-2">{label}</summary>
      {open && <pre className="max-h-[420px] overflow-auto px-3 pb-3 font-mono text-[11.5px] leading-relaxed text-ink-2">{JSON.stringify(value, null, 2)}</pre>}
    </details>
  );
}

/**
 * A modal that collects a reason (and optional extra fields) before a manual change. The submit
 * handler receives the reason; returning false keeps the dialog open. Like every dialog it never closes on
 * an outside click (DESIGN §6.8); Esc and 取消 close it and focus returns to the opener.
 */
export function ReasonDialog({
  open,
  title,
  description,
  confirmLabel = "确认",
  danger,
  requireReason = true,
  children,
  onClose,
  onSubmit,
  busy,
}: {
  open: boolean;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  requireReason?: boolean;
  children?: ReactNode;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<boolean | void> | boolean | void;
  busy?: boolean;
}) {
  const portal = useNewsPortal();
  const [reason, setReason] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  // These dialogs open from page state, not a Dialog.Trigger, so Radix has no trigger to refocus; keep the
  // control that was focused when the dialog opened and hand focus back to it on close. Chromium marks focus as
  // focus-visible after any key press and a scripted focus inherits it, so the control gets its ring back only if
  // it showed one when the dialog opened: after a pointer open, Escape lights nothing up (KB-198).
  const opener = useRef<{ element: HTMLElement; ring: boolean } | null>(null);
  // A layout effect runs before Radix moves focus into the panel (its focus scope uses a passive effect).
  useLayoutEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement ? { element: active, ring: active.matches(":focus-visible") } : null;
  }, [open]);
  const missing = requireReason && !reason.trim();
  async function submit() {
    if (missing || busy) return;
    const closed = await onSubmit(reason.trim());
    if (closed !== false) onClose();
  }
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); else setReason(""); }}>
      <Dialog.Portal container={portal}>
        <Dialog.Overlay className="news-overlay scrim fixed inset-0 z-[75]" />
        <Dialog.Content
          onOpenAutoFocus={(event) => { event.preventDefault(); setReason(""); ref.current?.focus(); }}
          onCloseAutoFocus={(event) => {
            const target = opener.current;
            opener.current = null;
            if (target?.element.isConnected) {
              event.preventDefault();
              target.element.focus({ focusVisible: target.ring });
            }
          }}
          onPointerDownOutside={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed left-1/2 top-1/2 z-[76] max-h-[calc(100%-32px)] w-[min(460px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-sheet border border-line bg-raised p-5 shadow-[var(--float-shadow)] news-dialog outline-none"
        >
          <div className="-mr-2 -mt-1 flex items-start justify-between gap-3">
            <Dialog.Title className="pt-1 text-[16px] font-semibold text-ink">{title}</Dialog.Title>
            <Dialog.Close className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:bg-hover hover:text-ink" aria-label="关闭">
              <IconClose size={16} />
            </Dialog.Close>
          </div>
          {description ? <Dialog.Description asChild><div className="mt-1.5 text-[13px] leading-relaxed text-ink-3">{description}</div></Dialog.Description> : <Dialog.Description className="sr-only">{requireReason ? "填写原因后确认" : "确认这次改动"}</Dialog.Description>}
          {children && <div className="mt-4 space-y-3">{children}</div>}
          <div className="mt-4">
            <Field label={requireReason ? "原因（写进审计记录）" : "备注（可选）"}>
              <Textarea
                ref={ref}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) void submit(); }}
                placeholder={requireReason ? "为什么做这个改动" : ""}
                rows={2}
              />
            </Field>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <Button tone="secondary" onClick={onClose}>取消</Button>
            <Button tone={danger ? "danger" : "primary"} busy={busy} disabled={missing} onClick={() => void submit()}>
              {confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function KV({ items }: { items: Array<[ReactNode, ReactNode]> }) {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-[13px]">
      {items.map(([k, v], i) => (
        <div key={i} className="contents">
          <dt className="text-ink-3">{k}</dt>
          <dd className="min-w-0 break-words text-ink-2">{v ?? <span className="text-ink-4">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
