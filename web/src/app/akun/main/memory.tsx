"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { seeded, shuffle } from "@/lib/game-data";
import { photos, type PhotoName } from "@/lib/photos";
import { ResultPanel, useFinish } from "./result";

const FACES: PhotoName[] = ["pyramids", "azhar", "felucca", "skyline", "wing", "cgk"];
const deal = (seed: number) => shuffle([...FACES, ...FACES], seeded(seed));

export function Memory({ seed }: { seed: number }) {
  const [round, setRound] = useState(0);
  const [cards, setCards] = useState(() => deal(seed));
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<PhotoName[]>([]);
  const [moves, setMoves] = useState(0);
  const { result, send } = useFinish("memori");
  const done = found.length === FACES.length;

  // Two different cards stay open just long enough to remember them.
  useEffect(() => {
    if (open.length < 2) return;
    const t = setTimeout(() => setOpen([]), 900);
    return () => clearTimeout(t);
  }, [open]);

  const flip = (i: number) => {
    if (open.length === 2 || open.includes(i) || found.includes(cards[i])) return;
    if (open.length === 0) return setOpen([i]);
    const n = moves + 1;
    setMoves(n);
    if (cards[open[0]] !== cards[i]) return setOpen([open[0], i]);
    const now = [...found, cards[i]];
    setFound(now);
    setOpen([]);
    if (now.length === FACES.length) send(Math.max(10, 100 - (n - FACES.length) * 5));
  };
  const again = () => {
    setCards(deal(seed + (round + 1) * 101));
    setRound(round + 1);
    setOpen([]);
    setFound([]);
    setMoves(0);
  };

  return (
    <div>
      {done ? (
        <div className="mb-6">
          <ResultPanel
            title={`Selesai dalam ${moves} langkah`}
            note={moves <= 9 ? "Ingatanmu tajam." : "Coba lagi dengan langkah lebih sedikit."}
            result={result}
            onAgain={again}
          />
        </div>
      ) : (
        <p className="mb-3 text-sm text-ink/75" role="status">
          {found.length} dari {FACES.length} pasang, {moves} langkah
        </p>
      )}
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:max-w-3xl">
        {cards.map((name, i) => {
          const ok = found.includes(name);
          const up = ok || open.includes(i);
          return (
            <li key={`${round}-${i}`}>
              <button
                type="button"
                onClick={() => flip(i)}
                aria-label={up ? photos[name].alt : `Kartu ${i + 1}, tertutup`}
                className={`relative block aspect-square w-full overflow-hidden rounded-xl bg-brand-700 ${ok ? "ring-3 ring-brand-300" : "hover:bg-brand-800"}`}
              >
                {/* Every photo is loaded from the start, so a first flip is not an empty card. */}
                <Image
                  src={photos[name].src}
                  alt=""
                  fill
                  loading="eager"
                  sizes="(min-width:640px) 190px, 33vw"
                  className={`object-cover transition-opacity duration-150 ${up ? "opacity-100" : "opacity-0"}`}
                />
                {!up && (
                  <svg viewBox="0 0 64 64" aria-hidden className="absolute inset-0 m-auto w-1/2">
                    <path d="M4 34 58 12 40 56 30 40Z" fill="#7ccbfb" />
                  </svg>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-ink/65">
        Foto:{" "}
        {FACES.map((n, i) => (
          <span key={n}>
            {i > 0 && ", "}
            <a href={photos[n].url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              {photos[n].by}
            </a>
          </span>
        ))}
      </p>
    </div>
  );
}