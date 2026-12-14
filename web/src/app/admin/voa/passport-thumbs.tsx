"use client";

import { useState } from "react";
import type { PassportPhoto } from "@/lib/passport-photos";

const viewerButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-white/20 bg-white/10 px-4 text-sm font-medium text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/** Passport previews on an order in the VOA list. Tap one to view it large. */
export function PassportThumbs({
  photos,
  pax,
  compact = false,
}: {
  photos: PassportPhoto[];
  pax: number;
  compact?: boolean;
}) {
  const [open, setOpen] = useState<PassportPhoto | null>(null);
  if (photos.length === 0)
    return (
      <p className="text-xs text-ink/60">
        Foto paspor belum ada
      </p>
    );

  const size = compact ? "h-10 w-14 rounded-md" : "h-20 w-28 rounded-lg";
  const tile = `relative z-10 block shrink-0 overflow-hidden bg-brand-50 ring-1 ring-ink/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${size}`;
  const shown = photos.slice(0, compact ? 2 : 6);
  const note = [
    photos.length > shown.length && `+${photos.length - shown.length} lagi`,
    photos.length < pax && `${photos.length} dari ${pax} paspor`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className={compact ? "flex items-center gap-1.5" : ""}>
      <ul className={`flex ${compact ? "gap-1.5" : "flex-wrap gap-2"}`}>
        {shown.map((p) => (
          <li key={p.fileId}>
            {p.isPhoto ? (
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Lihat paspor ${p.name}`}
                title={p.name}
                onClick={() => setOpen(p)}
                className={`${tile} cursor-zoom-in`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/admin/voa/paspor/${p.fileId}`}
                  alt=""
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <a
                href={`/f/${p.shareToken}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Buka file paspor ${p.name}`}
                title={p.name}
                className={`${tile} !grid place-items-center text-brand-700 hover:bg-brand-100`}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
                  <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6M9 17h4" />
                </svg>
              </a>
            )}
          </li>
        ))}
      </ul>
      {note && (
        <p className={`text-xs text-ink/60 ${compact ? "" : "mt-1.5"}`}>
          {note}
        </p>
      )}

      {open && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          aria-label={`Paspor ${open.name}`}
          onClose={() => setOpen(null)}
          className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overscroll-contain bg-[#07111e] p-0 text-white"
        >
          <div className="mx-auto flex h-dvh max-w-5xl flex-col gap-4 p-4 sm:px-8">
            <header className="flex items-center justify-between gap-3">
              <p className="min-w-0 truncate font-semibold">{open.name}</p>
              <form method="dialog">
                <button autoFocus className={viewerButton}>
                  Tutup
                </button>
              </form>
            </header>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/admin/voa/paspor/${open.fileId}?besar=1`}
              alt={`Foto paspor ${open.name}`}
              className="min-h-0 flex-1 object-contain"
            />
            <a
              href={`/f/${open.shareToken}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`${viewerButton} self-center`}
            >
              Buka foto asli
            </a>
          </div>
        </dialog>
      )}
    </div>
  );
}