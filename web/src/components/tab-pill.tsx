"use client";

import { useLayoutEffect, useRef } from "react";

// Where the pill was last seen on screen. Each page renders its own tab bar, so
// the new one picks up from here and the pill still slides between pages.
let lastLeft: number | null = null;

/**
 * The highlight behind the open tab of a phone bottom bar; slides to the next tab.
 * Goes inside the bar's <ul> (position: relative, px-2, equal columns).
 */
export function TabPill({ index, count }: { index: number; count: number }) {
  const ref = useRef<HTMLLIElement>(null);
  const visible = index >= 0;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !visible) return;
    const from = lastLeft;
    const { left, width } = el.getBoundingClientRect();
    if (
      from !== null &&
      width > 0 &&
      Math.abs(from - left) > 1 &&
      matchMedia("(prefers-reduced-motion: no-preference)").matches
    )
      el.animate(
        [{ transform: `translateX(${from - left}px)` }, { transform: "none" }],
        { duration: 380, easing: "cubic-bezier(0.3, 1.25, 0.4, 1)" },
      );
    return () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0) lastLeft = r.left;
    };
    // Only on mount: within one bar the CSS transition below does the sliding.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <li
      ref={ref}
      aria-hidden
      className={`pointer-events-none absolute inset-y-0 left-2 flex flex-col items-center justify-center gap-0.5 text-xs duration-[380ms] ease-[cubic-bezier(0.3,1.25,0.4,1)] motion-safe:transition-[translate,opacity] ${visible ? "" : "opacity-0"}`}
      style={{
        width: `calc((100% - 1rem) / ${count})`,
        translate: `${Math.max(index, 0) * 100}% 0`,
      }}
    >
      <span className="h-8 w-14 rounded-full bg-brand-200" />
      {/* Same height as a tab label, so the pill lines up with the icons. */}
      <span className="invisible">a</span>
    </li>
  );
}
