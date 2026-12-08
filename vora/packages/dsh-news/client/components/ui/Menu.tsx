import { useState, type ReactNode } from "react";
import { DropdownMenu } from "radix-ui";
import { Hint } from "./Hint";
import { useNewsPortal } from "../../bridge";
import { useFocusReturn } from "../../lib/focus-return";

/**
 * A small dropdown anchored to an icon button. Radix owns keyboard, focus and placement (DESIGN §6); the
 * panel is float glass sized to its content, and the icon-only trigger carries a visible hint.
 */
export function Menu({ trigger, label, children, align = "right" }: { trigger: ReactNode; label: string; children: (close: () => void) => ReactNode; align?: "left" | "right" }) {
  const portal = useNewsPortal();
  const [open, setOpen] = useState(false);
  const focusReturn = useFocusReturn();
  return (
    <DropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
      <Hint label={label}>
        <DropdownMenu.Trigger
          {...focusReturn.triggerProps}
          aria-label={label}
          className="inline-flex size-8 items-center justify-center rounded-full text-ink-3 transition-colors duration-150 hover:bg-hover hover:text-ink data-[state=open]:bg-hover data-[state=open]:text-ink"
        >
          {trigger}
        </DropdownMenu.Trigger>
      </Hint>
      <DropdownMenu.Portal container={portal}>
        <DropdownMenu.Content
          align={align === "right" ? "end" : "start"}
          sideOffset={6}
          collisionPadding={12}
          onCloseAutoFocus={focusReturn.onCloseAutoFocus}
          className="glass-pop z-[100] min-w-[max(8em,var(--radix-dropdown-menu-trigger-width))] max-w-[min(320px,calc(100vw-24px))] rounded-card border border-line p-1.5 anim-drop-in"
        >
          {children(() => setOpen(false))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** One entry of a Menu (an action or a download link). */
export function MenuItem({ icon, children, onSelect, href, download }: { icon?: ReactNode; children: ReactNode; onSelect?: () => void; href?: string; download?: boolean }) {
  const cls = "flex min-h-[34px] w-full cursor-pointer select-none items-center gap-2.5 rounded-control px-2.5 text-left text-[13px] text-ink outline-none data-[highlighted]:bg-hover";
  const inner = (
    <>
      {icon && <span className="flex text-ink-3">{icon}</span>}
      {children}
    </>
  );
  return href ? (
    <DropdownMenu.Item asChild onSelect={onSelect}>
      <a href={href} download={download} className={cls}>
        {inner}
      </a>
    </DropdownMenu.Item>
  ) : (
    <DropdownMenu.Item onSelect={onSelect} className={cls}>
      {inner}
    </DropdownMenu.Item>
  );
}
