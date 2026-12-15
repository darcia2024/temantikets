"use client";

import { useCallback, useEffect, useState } from "react";
import { btn } from "@/components/ui";
import { WORD_TRIES, type Mark } from "@/lib/game-data";
import type { PlayResult } from "@/lib/games";
import { guessWord } from "./actions";
import { ResultPanel } from "./result";

type Guess = { word: string; marks: Mark[] };

const KEYS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
const tone: Record<Mark, string> = {
  pas: "bg-navy text-white",
  ada: "bg-brand-300 text-navy",
  tidak: "bg-brand-100 text-ink/60",
};
const said: Record<Mark, string> = { pas: "tempat pas", ada: "ada, beda tempat", tidak: "tidak ada" };
const square: Record<Mark, string> = { pas: "🟦", ada: "🔹", tidak: "⬜" };

export function WordGame({ before, answer, saved, shareUrl }: { before: Guess[]; answer: string | null; saved: PlayResult; shareUrl: string }) {
  const [guesses, setGuesses] = useState(before);
  const [word, setWord] = useState(answer);
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(saved);
  const over = word !== null;
  const won = over && guesses.at(-1)?.word === word;

  const press = useCallback(
    async (key: string) => {
      if (over || busy) return;
      setNote("");
      if (key === "HAPUS") return setTyped((t) => t.slice(0, -1));
      if (key !== "KIRIM") return setTyped((t) => (t.length < 5 ? t + key : t));
      if (typed.length < 5) return setNote("Isi lima huruf dulu.");
      setBusy(true);
      const r = await guessWord(typed).catch(() => null);
      setBusy(false);
      if (!r) return setNote("Belum terkirim. Cek internet lalu coba lagi.");
      if (!r.ok) return setNote(r.message);
      setGuesses((g) => [...g, { word: typed, marks: r.marks }]);
      setTyped("");
      setResult(r.result);
      setWord(r.word);
    },
    [over, busy, typed],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Backspace") press("HAPUS");
      else if (e.key === "Enter") {
        // Enter on a focused key or link keeps its own meaning.
        if (e.target instanceof HTMLElement && e.target.closest("button, a")) return;
        press("KIRIM");
      } else if (/^[a-z]$/i.test(e.key)) press(e.key.toUpperCase());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  const letters = new Map<string, Mark>();
  const rank = { tidak: 0, ada: 1, pas: 2 };
  for (const g of guesses)
    [...g.word].forEach((c, i) => {
      const old = letters.get(c);
      if (!old || rank[g.marks[i]] > rank[old]) letters.set(c, g.marks[i]);
    });

  const share = `https://wa.me/?text=${encodeURIComponent(
    `Tebak Kata Temantiket, ${won ? guesses.length : "gagal"}/${WORD_TRIES}\n${guesses
      .map((g) => g.marks.map((m) => square[m]).join(""))
      .join("\n")}\n\n${shareUrl}`,
  )}`;

  return (
    <div className="mx-auto max-w-md">
      <ol className="mx-auto grid max-w-60 gap-1.5 sm:max-w-72" aria-label="Tebakan">
        {Array.from({ length: WORD_TRIES }, (_, r) => {
          const g = guesses[r];
          const text = g?.word ?? (r === guesses.length ? typed : "");
          return (
            <li key={r} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }, (_, c) => (
                <span
                  key={c}
                  className={`grid aspect-square place-items-center rounded-lg text-2xl font-bold ${
                    g ? tone[g.marks[c]] : text[c] ? "bg-white ring-2 ring-brand-500" : "bg-white ring-1 ring-ink/25"
                  }`}
                >
                  {text[c] ?? ""}
                  {g && <span className="sr-only">, {said[g.marks[c]]}</span>}
                </span>
              ))}
            </li>
          );
        })}
      </ol>
      <p role="status" className="my-2 min-h-5 text-center text-sm font-semibold">
        {note}
      </p>
      {over ? (
        <>
          <ResultPanel
            title={won ? `Ketemu: ${word}` : `Katanya: ${word}`}
            note={won ? `Percobaan ke-${guesses.length} dari ${WORD_TRIES}.` : "Besok ada kata baru."}
            result={result}
          />
          <a href={share} target="_blank" rel="noopener noreferrer" className={`${btn.wa} mt-3 w-full`}>
            Bagikan hasil ke WhatsApp
          </a>
        </>
      ) : (
        <>
          <div className="space-y-1.5" aria-label="Papan ketik" role="group">
            {KEYS.map((row, i) => (
              <div key={row} className="flex justify-center gap-1">
                {i === 2 && (
                  <button type="button" onClick={() => press("HAPUS")} className="h-12 flex-[1.7] rounded-md bg-brand-200 text-xs font-semibold">
                    Hapus
                  </button>
                )}
                {[...row].map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => press(k)}
                    className={`h-12 max-w-11 flex-1 rounded-md font-semibold ${
                      letters.has(k)
                        ? letters.get(k) === "tidak"
                          ? "bg-ink/5 text-ink/45"
                          : tone[letters.get(k)!]
                        : "bg-brand-100 hover:bg-brand-200"
                    }`}
                  >
                    {k}
                  </button>
                ))}
                {i === 2 && (
                  <button
                    type="button"
                    onClick={() => press("KIRIM")}
                    disabled={busy}
                    className="h-12 flex-[1.7] rounded-md bg-brand-700 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    Kirim
                  </button>
                )}
              </div>
            ))}
          </div>
          <ul className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-sm">
            {(["pas", "ada", "tidak"] as const).map((m) => (
              <li key={m} className="flex items-center gap-2">
                <span className={`h-4 w-4 rounded ${tone[m]}`} aria-hidden />
                {m === "pas" ? "Tempat pas" : m === "ada" ? "Ada, beda tempat" : "Tidak ada"}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}