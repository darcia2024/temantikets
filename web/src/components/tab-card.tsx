"use client";

import Image from "next/image";
import { useState } from "react";

export type TabItem = {
  label: string;
  title: string;
  body: string;
  href: string;
  cta: string;
  img: { src: string; alt: string };
};

/** White card with a photo, text and a segmented tab row underneath. */
export function TabCard({ items }: { items: TabItem[] }) {
  const [i, setI] = useState(0);
  const it = items[i];
  return (
    <div className="rounded-3xl bg-white p-2 shadow-xl shadow-ink/5 ring-1 ring-ink/5">
      <div className="grid gap-5 rounded-2xl bg-white p-4 sm:grid-cols-[180px_minmax(0,1fr)] sm:p-5">
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-brand-50 sm:aspect-square">
          <Image
            key={it.img.src}
            src={it.img.src}
            alt={it.img.alt}
            fill
            sizes="200px"
            className="object-cover"
          />
        </div>
        <div className="flex flex-col justify-center">
          <p className="text-lg font-semibold">{it.title}</p>
          <p className="mt-2 text-sm leading-relaxed text-ink/75">{it.body}</p>
          <a
            href={it.href}
            className="group mt-4 inline-flex w-fit items-center gap-2 text-sm font-medium"
          >
            {it.cta}
            <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-white transition group-hover:bg-brand-600">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <path
                  d="M5 12h14m-5-5 5 5-5 5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </a>
        </div>
      </div>
      <div
        role="tablist"
        className="mt-2 grid grid-cols-3 gap-1 rounded-2xl bg-ink/[0.03] p-1"
      >
        {items.map((x, n) => (
          <button
            key={x.label}
            type="button"
            role="tab"
            aria-selected={n === i}
            onClick={() => setI(n)}
            className={`rounded-xl px-2 py-2.5 text-xs font-medium transition sm:text-sm ${
              n === i
                ? "bg-ink text-white shadow-sm"
                : "text-ink/75 hover:text-ink"
            }`}
          >
            {x.label}
          </button>
        ))}
      </div>
    </div>
  );
}
