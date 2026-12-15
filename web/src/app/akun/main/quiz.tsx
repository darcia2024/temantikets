"use client";

import { useEffect, useRef, useState } from "react";
import { btn } from "@/components/ui";
import type { PlayResult } from "@/lib/games";
import { answerQuiz, type AnswerResult } from "./actions";
import { ResultPanel } from "./result";

type Item = { q: string; options: string[] };

export function Quiz({ items, done, right: rightBefore, saved }: { items: Item[]; done: number; right: number; saved: PlayResult }) {
  const [index, setIndex] = useState(done);
  const [right, setRight] = useState(rightBefore);
  const [picked, setPicked] = useState<number | null>(null);
  const [reply, setReply] = useState<AnswerResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<PlayResult>(saved);
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (reply) nextRef.current?.focus();
  }, [reply]);

  const item = items[index];
  if (!item)
    return (
      <ResultPanel
        title={`${right} dari ${items.length} benar`}
        note={right === items.length ? "Sempurna. Kamu siap jadi pemandu di Kairo." : "Besok ada lima soal baru."}
        result={result}
      />
    );

  const pick = async (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    setFailed(false);
    const r = await answerQuiz(index, i).catch(() => null);
    if (!r) {
      setPicked(null);
      setFailed(true);
      return;
    }
    if (r.right) setRight((n) => n + 1);
    if (r.result) setResult(r.result);
    setReply(r);
  };

  return (
    <div>
      <div className="flex gap-1.5" aria-hidden>
        {items.map((_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full ${i < index ? "bg-brand-700" : i === index ? "bg-brand-300" : "bg-brand-100"}`} />
        ))}
      </div>
      <p className="mt-3 text-sm text-ink/70">
        Soal {index + 1} dari {items.length}
      </p>
      <h2 className="mt-1 text-balance text-xl font-bold leading-snug tracking-[-0.022em] sm:text-2xl">{item.q}</h2>
      <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {item.options.map((o, i) => {
          const isAnswer = reply?.answer === i;
          const isWrong = reply && picked === i && !reply.right;
          return (
            <li key={o}>
              <button
                type="button"
                onClick={() => pick(i)}
                disabled={picked !== null}
                className={`min-h-14 w-full rounded-xl px-4 py-3 text-left font-semibold transition-colors ${
                  isAnswer
                    ? "bg-brand-700 text-white"
                    : isWrong
                      ? "bg-navy text-white line-through"
                      : picked === i
                        ? "bg-brand-200"
                        : "bg-brand-100 enabled:hover:bg-brand-200"
                }`}
              >
                {o}
                {isAnswer && <span className="sr-only">, jawaban benar</span>}
                {isWrong && <span className="sr-only">, salah</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div aria-live="polite" className="mt-4 min-h-28">
        {failed && <p className="font-semibold">Jawaban belum terkirim. Cek internet, atau muat ulang halaman ini.</p>}
        {reply && (
          <>
            <p className="font-bold">{reply.right ? "Benar!" : `Jawabannya: ${item.options[reply.answer]}`}</p>
            <p className="text-ink/80">{reply.fact}</p>
            <button
              ref={nextRef}
              type="button"
              onClick={() => {
                setIndex(index + 1);
                setPicked(null);
                setReply(null);
              }}
              className={`${btn.primary} mt-3 max-sm:w-full`}
            >
              {index + 1 === items.length ? "Lihat hasil" : "Soal berikutnya"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}