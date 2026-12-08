import {
  Children,
  isValidElement,
  useState,
  type SelectHTMLAttributes,
} from "react";
import { Select as Primitive } from "radix-ui";
import { useNewsPortal } from "../../bridge";
import { useFocusReturn } from "../../lib/focus-return";
import { IconCheck, IconChevronDown } from "../icons";
export function Select({
  value,
  defaultValue,
  onChange,
  children,
  className = "",
  disabled,
  name,
  id,
  "aria-label": label,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const portal = useNewsPortal(),
    [uncontrolled, setUncontrolled] = useState(String(defaultValue ?? "")),
    focusReturn = useFocusReturn();
  const options = Children.toArray(children)
    .filter(isValidElement)
    .map((child: any) => ({
      value: String(child.props.value ?? ""),
      label: child.props.children,
      disabled: child.props.disabled,
    }));
  const encode = (v: string) => (v === "" ? "__news_empty__" : v);
  return (
    <Primitive.Root
      name={name}
      disabled={disabled}
      value={encode(String(value ?? uncontrolled))}
      onValueChange={(v) => {
        const next = v === "__news_empty__" ? "" : v;
        setUncontrolled(next);
        onChange?.({
          target: { value: next },
          currentTarget: { value: next },
        } as any);
      }}
    >
      <Primitive.Trigger
        {...focusReturn.triggerProps}
        id={id}
        aria-label={label}
        className={`group flex h-9 w-full items-center justify-between gap-2 rounded-action border border-line-strong bg-field pl-3.5 pr-2.5 text-[13px] text-ink outline-none transition-[border-color,box-shadow] duration-150 focus-visible:border-ink-3 disabled:opacity-40 ${className}`}
      >
        <span className="min-w-0 truncate"><Primitive.Value /></span>
        {/* asChild puts the class on the svg itself, so the chevron sits on the trigger's centre (KB-187). */}
        <Primitive.Icon asChild>
          <IconChevronDown size={14} className="shrink-0 text-ink-3 transition-transform duration-200 group-data-[state=open]:rotate-180" />
        </Primitive.Icon>
      </Primitive.Trigger>
      <Primitive.Portal container={portal}>
        <Primitive.Content
          position="popper"
          sideOffset={5}
          collisionPadding={10}
          onCloseAutoFocus={focusReturn.onCloseAutoFocus}
          className="glass-pop z-[100] max-h-[var(--radix-select-content-available-height)] min-w-[max(8em,var(--radix-select-trigger-width))] max-w-[min(320px,calc(100vw-24px))] overflow-hidden rounded-card border border-line p-1.5 anim-drop-in"
        >
          <Primitive.Viewport>
            {options.map((o) => (
              <Primitive.Item
                key={o.value}
                value={encode(o.value)}
                disabled={o.disabled}
                className="flex min-h-[34px] cursor-pointer select-none items-center justify-between gap-3 rounded-control px-2.5 text-[13px] text-ink outline-none data-[highlighted]:bg-hover data-[disabled]:cursor-default data-[disabled]:opacity-45"
              >
                <Primitive.ItemText>{o.label}</Primitive.ItemText>
                <Primitive.ItemIndicator className="flex text-link">
                  <IconCheck size={14} />
                </Primitive.ItemIndicator>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
