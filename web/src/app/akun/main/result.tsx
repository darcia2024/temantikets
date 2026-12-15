"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { btn } from "@/components/ui";
import type { ArcadeId } from "@/lib/game-data";
import type { PlayResult } from "@/lib/games";
import { finishGame } from "./actions";

/** Sends a finished score. `result` is undefined while it is on its way, null when it failed. */
export function useFinish(game: ArcadeId) {
  const [result, setResult] = useState<PlayResult | null | undefined>(undefined);
  const turn = useRef(0);
  const send = useCallback(
    async (score: number) => {
      const mine = ++turn.current;
      setResult(undefined);
      const r = await finishGame(game, score).catch(() => null);
      // A slow answer must not land on the next round.
      if (mine === turn.current) setResult(r);
    },
    [game],
  );
  return { result, send };
}

/** What the points did, in one line. */
export function pointsText(r: PlayResult | null | undefined): string {
  if (r === undefined) return "Menyimpan skor...";
  if (r === null) return "Skor belum tersimpan. Cek internet lalu main lagi.";
  if (r.won > 0) return `+${r.won} poin masuk. Hari ini ${r.today} dari ${r.max} poin.`;
  if (r.max === 0) return "Skor tersimpan.";
  if (r.today >= r.max) return "Poin hari ini sudah penuh. Main lagi tetap boleh.";
  return `Skor tersimpan. Hari ini ${r.today} dari ${r.max} poin.`;
}

export function ResultPanel({
  title,
  note,
  result,
  onAgain,
}: {
  title: string;
  note?: string;
  result: PlayResult | null | undefined;
  onAgain?: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  // A round can end with the result above or below what is on screen.
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div ref={box} className="scroll-my-4 rounded-xl bg-brand-200 p-5 text-navy" role="status">
      <p className="text-xl font-bold leading-tight tracking-[-0.022em] sm:text-2xl">{title}</p>
      {note && <p className="mt-1">{note}</p>}
      <p className="mt-1 text-sm font-semibold">{pointsText(result)}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {onAgain && (
          <button type="button" onClick={onAgain} className={`${btn.primary} !bg-navy !text-white hover:!bg-brand-900`}>
            Main lagi
          </button>
        )}
        <Link href="/akun/main" className={btn.secondary}>
          Permainan lain
        </Link>
      </div>
    </div>
  );
}