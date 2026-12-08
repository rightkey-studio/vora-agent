import { useEffect, useRef, useState } from "react";

/**
 * True while a sticky element rests at its sticky offset, i.e. while content scrolls beneath it. The offset is
 * read from the element itself, so it follows the breakpoint that sets it.
 */
export function useStuck<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const root = el?.closest<HTMLElement>(".news-scroll");
    if (!el || !root) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const offset = parseFloat(getComputedStyle(el).top) || 0;
      setStuck(root.scrollTop > 0 && el.getBoundingClientRect().top - root.getBoundingClientRect().top <= offset + 0.5);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    root.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      root.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);
  return [ref, stuck] as const;
}
