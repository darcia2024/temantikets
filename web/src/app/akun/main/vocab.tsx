"use client";

import { useState } from "react";
import { seeded, shuffle, VOCAB } from "@/lib/game-data";
import { ResultPanel, useFinish } from "./result";

const PAIRS = 6;
const deal = (seed: number) => {
  const random = seeded(seed);
  const left = shuffle(VOCAB, random).slice(0, PAIRS);
  return { left, right: shuffle(left, random) };
};

export function Vocab({ seed }: { seed: number }) {
  const [round, setRound] = useState(0);
  const [cards, setCards] = useState(() => deal(seed));
  const [ar, setAr] = useState<string | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [found, setFound] = useState<string[]>([]);
  const [misses, setMisses] = useState(0);
  const [wrong, setWrong] = useState(false);
  const { result, send } = useFinish("kosakata");
  const done = found.length === PAIRS;

  const choose = (side: "ar" | "id", key: string) => {
    const a = side === "ar" ? key : ar;
    const b = side === "id" ? key : id;
    setWrong(false);
    if (!a || !b) {
      setAr(a);
      setId(b);
      return;
    }
    setAr(null);
    setId(null);
    if (a !== b) {
      setMisses((n) => n + 1);
      setWrong(true);
      return;
    }
    const now = [...found, a];
    setFound(now);
    if (now.length === PAIRS) send(Math.max(10, 100 - misses * 10));
  };
  const again = () => {
    setCards(deal(seed + (round + 1) * 101));
    setRound(round + 1);
    setFound([]);
    setMisses(0);
    setWrong(false);
  };
  const card = (on: boolean, ok: boolean) =>
    `flex min-h-17 w-full flex-col items-center justify-center rounded-xl px-2 py-2 text-center leading-tight transition-colors ${
      ok ? "bg-brand-700 text-white" : on ? "bg-brand-200 ring-2 ring-navy" : "bg-brand-100 hover:bg-brand-200"
    }`;

  return (
    <div>
      {done && (
        <div className="mb-6">
          <ResultPanel
            title={misses === 0 ? "Tanpa salah sama sekali!" : `Selesai, salah ${misses} kali`}
            note="Baca sekali lagi daftar di bawah, biar ingat waktu di Kairo."
            result={result}
            onAgain={again}
          />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        <ul className="space-y-2.5">
          {cards.left.map((v) => {
            const ok = found.includes(v.say);
            return (
              <li key={v.say}>
                <button type="button" disabled={ok} aria-pressed={ar === v.say} onClick={() => choose("ar", v.say)} className={card(ar === v.say, ok)}>
                  <span lang="ar" dir="rtl" className="text-xl font-bold">
                    {v.ar}
                  </span>
                  <span className={`text-sm ${ok ? "" : "text-ink/75"}`}>{v.say}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <ul className="space-y-2.5">
          {(done ? cards.left : cards.right).map((v) => {
            const ok = found.includes(v.say);
            return (
              <li key={v.say}>
                <button type="button" disabled={ok} aria-pressed={id === v.say} onClick={() => choose("id", v.say)} className={`${card(id === v.say, ok)} font-semibold`}>
                  {v.id}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p role="status" className="mt-4 min-h-6 text-sm font-semibold">
        {wrong ? "Belum pas, coba pasangan lain." : !done && found.length > 0 ? `${found.length} dari ${PAIRS} pasang` : ""}
      </p>
    </div>
  );
}