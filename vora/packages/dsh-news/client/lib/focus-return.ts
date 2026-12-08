import { useRef } from "react";

/**
 * Radix hands focus back to a menu or select trigger with a plain focus(), and Chromium rings it after any key
 * press, so Escape after a pointer open would light the trigger up (KB-198). The trigger records how it was last
 * opened: a pointer press counts as the pointer, a key press as the keyboard. On close the content returns focus
 * the same way, unless an item already moved it on (into a dialog, say).
 */
export function useFocusReturn() {
  const trigger = useRef<HTMLButtonElement>(null);
  const keyboard = useRef(true);
  return {
    triggerProps: {
      ref: trigger,
      onPointerDown: () => { keyboard.current = false; },
      onKeyDown: () => { keyboard.current = true; },
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      const active = document.activeElement;
      if (active !== null && active !== document.body) return;
      trigger.current?.focus({ preventScroll: true, focusVisible: keyboard.current });
    },
  };
}
