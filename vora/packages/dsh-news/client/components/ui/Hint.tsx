import type { ReactNode } from "react";
import { Tooltip } from "radix-ui";
import { useNewsPortal } from "../../bridge";

/** The visible hint an icon-only control needs besides its name (DESIGN §6.6); never a native title. */
export function Hint({ label, children }: { label: string; children: ReactNode }) {
  const portal = useNewsPortal();
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal container={portal}>
        <Tooltip.Content side="bottom" sideOffset={6} collisionPadding={8} className="news-tooltip">
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
