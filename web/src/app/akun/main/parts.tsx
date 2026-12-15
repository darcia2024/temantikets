import type { GameId } from "@/db/schema";

const base = { fill: "none", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** One small drawing per game, in the three brand colours. */
export function GameArt({ game, className = "" }: { game: Exclude<GameId, "absen">; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      {game === "kata" &&
        [0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => (
            <rect
              key={`${r}${c}`}
              x={5 + c * 19}
              y={5 + r * 19}
              width="16"
              height="16"
              rx="3"
              fill={r === 2 ? "#0a1f44" : (r + c) % 2 ? "#7ccbfb" : "#fff"}
            />
          )),
        )}
      {game === "kuis" && (
        <>
          <path d="M4 54 25 18l21 36Z" fill="#0a1f44" />
          <path d="M28 54 44 28l16 26Z" fill="#7ccbfb" />
          <circle cx="50" cy="12" r="6" fill="#fff" />
        </>
      )}
      {game === "koper" && (
        <>
          <rect x="8" y="42" width="48" height="16" rx="3" fill="#0a1f44" />
          <rect x="12" y="24" width="42" height="16" rx="3" fill="#7ccbfb" />
          <rect x="17" y="8" width="30" height="14" rx="3" fill="#fff" />
          <path d="M27 8V4h10v4" stroke="#0a1f44" {...base} />
        </>
      )}
      {game === "kosakata" && (
        <>
          <path d="M4 8h34v22H18l-8 8v-8H4Z" fill="#0a1f44" />
          <path d="M26 34h34v20h-6v7l-8-7H26Z" fill="#7ccbfb" />
          <path d="M12 19h18M34 44h18" stroke="#fff" {...base} />
        </>
      )}
      {game === "memori" && (
        <>
          <rect x="5" y="9" width="25" height="34" rx="3" fill="#0a1f44" />
          <rect x="34" y="21" width="25" height="34" rx="3" fill="#7ccbfb" />
          <path d="m10 37 8-14 8 14Z" fill="#fff" />
          <path d="m39 49 8-14 8 14Z" fill="#fff" />
        </>
      )}
      {game === "terbang" && <path d="M4 34 58 12 40 56 30 40Z" fill="#fff" />}
    </svg>
  );
}