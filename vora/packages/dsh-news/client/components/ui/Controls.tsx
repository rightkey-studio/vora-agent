import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Switch } from "radix-ui";

// Buttons follow DESIGN.md §6.1: a pill, 13px / 500, one primary per area. Pressing shrinks the fill
// inside the 1px border instead of scaling the whole control.
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed",
  secondary: "border-line-strong text-ink hover:bg-hover",
  ghost: "text-ink-2 hover:bg-hover hover:text-ink",
  danger: "border-line-strong text-error-ink hover:bg-error-soft",
};

export type ButtonSize = "sm" | "md" | "lg";
const SIZES: Record<ButtonSize, string> = { sm: "h-7 px-3", md: "h-8 px-6", lg: "h-9 px-6" };

/** The button's classes, for links that look like buttons. */
export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md"): string {
  return `relative inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-action border border-transparent text-[13px] font-medium leading-none transition-colors duration-150 active:bg-clip-padding disabled:pointer-events-none disabled:opacity-40 aria-disabled:pointer-events-none ${SIZES[size]} ${VARIANTS[variant]}`;
}

/**
 * A busy button stays focusable and keeps its width: a native `disabled` would drop focus to the page
 * while the request runs (KB-168), so it refuses activation through aria-disabled instead.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; busy?: boolean }>(function Button(
  { variant = "secondary", size = "md", busy = false, className = "", children, onClick, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      {...rest}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={busy ? undefined : onClick}
      className={`${buttonClass(variant, size)} ${className}`}
    >
      <span className={`inline-flex items-center gap-1.5 ${busy ? "opacity-0" : ""}`}>{children}</span>
      {busy && (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="size-3.5 animate-spin rounded-full border-[1.5px] border-current border-r-transparent" />
        </span>
      )}
    </button>
  );
});

/** An on/off setting (DESIGN §6.5): a 36×20 track with a 16px thumb, the accent when on. */
export const Toggle = forwardRef<HTMLButtonElement, { checked: boolean; onCheckedChange: (checked: boolean) => void; disabled?: boolean; id?: string; "aria-label"?: string }>(function Toggle(props, ref) {
  return (
    <Switch.Root
      ref={ref}
      {...props}
      className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-line-strong transition-colors duration-150 after:absolute after:-inset-y-1 after:inset-x-0 data-[state=checked]:bg-accent disabled:opacity-40"
    >
      <Switch.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/30%)] transition-transform duration-200 data-[state=checked]:translate-x-[18px]" />
    </Switch.Root>
  );
});

export { Select } from "./Select";
