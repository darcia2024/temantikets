"use client";

import { useState } from "react";

/** Copies text to the clipboard and briefly shows "Tersalin". */
export function CopyButton({
  text,
  label = "Salin",
  className = "",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {}
      }}
      className={`rounded-full px-4 py-2 text-sm font-medium transition ${done ? "bg-emerald-500 text-white" : "bg-white text-ink ring-1 ring-ink/15 hover:bg-ink/[0.03]"} ${className}`}
    >
      {done ? "Tersalin ✓" : label}
    </button>
  );
}
