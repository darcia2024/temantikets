"use client";

import Image from "next/image";
import { useState } from "react";
import { CARD_SLOTS } from "@/lib/member-card";

export type Stamp = { kind: "tiket" | "voa" | "student"; label: string };

// Where the 16 boxes sit on the back of the card, in percent of its width and height.
const COLS = [16.1, 34.2, 52.3, 70.4];
const ROWS = [21.2, 36.2, 50.5, 63.6];
const BOX = { w: 13.2, h: 10.6 };

const ICON: Record<Stamp["kind"], string> = {
  tiket: "M2 16l20-8-3 8-6-1-3 5-2-1 1-5z",
  voa: "M3 20 10 7l7 13zM13 20l4-7 4 7z",
  student: "M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5",
};

/** The Temantiket member card. Tap to turn it over; the back holds a stamp per finished order. */
export function MemberCard({
  name,
  number,
  since,
  stamps,
  prizes,
}: {
  name: string;
  number: string;
  since: string;
  /** Stamps on the card in use. */
  stamps: Stamp[];
  /** Short prize text in the box where it is won, e.g. 4 -> "50rb". */
  prizes: { at: number; text: string }[];
}) {
  const [back, setBack] = useState(false);
  const box = (i: number) => ({
    left: `${COLS[i % 4]}%`,
    top: `${ROWS[Math.floor(i / 4)]}%`,
    width: `${BOX.w}%`,
    height: `${BOX.h}%`,
  });
  return (
    <figure className="mx-auto w-full max-w-xs lg:max-w-none">
      <button
        type="button"
        onClick={() => setBack(!back)}
        aria-pressed={back}
        aria-label={back ? "Kartu member, sisi belakang. Ketuk untuk lihat depan." : "Kartu member. Ketuk untuk lihat cap order di belakang."}
        className="group block w-full perspective-[1400px]"
      >
        <span
          className={`relative block aspect-[4/5] w-full transition-transform duration-700 ease-[cubic-bezier(0.3,1.1,0.4,1)] transform-3d motion-reduce:transition-none ${back ? "rotate-y-180" : ""}`}
        >
          <span className="absolute inset-0 overflow-hidden rounded-2xl backface-hidden">
            <Image src="/kartu/depan.webp" alt="" fill sizes="(min-width:1024px) 320px, 320px" priority className="object-cover" />
            <span className="absolute inset-x-[8%] bottom-[7%] text-left text-white">
              <span className="block text-xs text-white/80">Nama member</span>
              <span className="block truncate text-xl font-bold leading-tight tracking-[-0.02em]">{name}</span>
              <span className="mt-3 flex justify-between gap-3 text-xs">
                <span>
                  <span className="block text-white/75">No. member</span>
                  <span className="block font-semibold tabular-nums tracking-[0.04em]">{number}</span>
                </span>
                <span className="text-right">
                  <span className="block text-white/75">Member sejak</span>
                  <span className="block font-semibold">{since}</span>
                </span>
              </span>
            </span>
          </span>
          <span className="absolute inset-0 overflow-hidden rounded-2xl rotate-y-180 backface-hidden">
            <Image src="/kartu/belakang.webp" alt="" fill sizes="(min-width:1024px) 320px, 320px" className="object-cover" />
            {prizes
              .filter((p) => p.at > stamps.length && p.at <= CARD_SLOTS)
              .map((p) => (
                <span key={p.at} className="absolute grid place-items-center text-center text-[0.7rem] font-bold leading-tight text-white" style={box(p.at - 1)}>
                  {p.text}
                </span>
              ))}
            {stamps.slice(0, CARD_SLOTS).map((s, i) => (
              <span key={i} title={s.label} className="absolute grid place-items-center bg-brand-300 text-navy" style={box(i)}>
                <svg viewBox="0 0 24 24" className="h-3/5 w-3/5" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
                  <path d={ICON[s.kind]} fill={s.kind === "student" ? "none" : "currentColor"} />
                </svg>
              </span>
            ))}
          </span>
        </span>
      </button>
      <figcaption className="mt-2 text-center text-xs text-ink/70">
        {back ? `${stamps.length} dari ${CARD_SLOTS} cap terisi. Ketuk lagi untuk lihat depan.` : "Ketuk kartu untuk lihat cap order kamu."}
      </figcaption>
    </figure>
  );
}
