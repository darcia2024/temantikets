"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * One setting. On a computer: what it is on the left, its controls on the right. On a phone
 * the page is a short list of names and a tap opens one; a link to #id opens it too.
 */
export function Setting({ id, title, note, children }: { id?: string; title: string; note: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!id) return;
    const read = () => {
      if (location.hash === `#${id}`) setOpen(true);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [id]);
  const text = (
    <>
      <span className="block text-base font-bold leading-tight lg:text-lg">{title}</span>
      <span className="mt-1 block text-sm font-normal text-ink/70">{note}</span>
    </>
  );
  return (
    <section
      id={id}
      className="grid scroll-mt-14 gap-x-14 border-t border-ink/15 lg:scroll-mt-20 lg:grid-cols-[18rem_minmax(0,44rem)] lg:gap-y-4 lg:py-9"
    >
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-4 py-4 text-left lg:hidden"
        >
          <span>{text}</span>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden className={`shrink-0 text-ink/50 transition-transform ${open ? "rotate-180" : ""}`}>
            <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span className="hidden lg:block">{text}</span>
      </h2>
      <div className={`min-w-0 pb-6 lg:block lg:pb-0 ${open ? "" : "hidden"}`}>{children}</div>
    </section>
  );
}
