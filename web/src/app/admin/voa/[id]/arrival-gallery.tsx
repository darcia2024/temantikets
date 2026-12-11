"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { SubmitButton } from "@/components/submit-button";

type ArrivalPhoto = {
  id: number;
  src: string;
  removeAction: () => Promise<void>;
};

const viewerButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-white/20 bg-white/10 px-4 text-sm font-medium text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export function ArrivalGallery({ photos }: { photos: ArrivalPhoto[] }) {
  const viewer = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const activePhoto = photos[index] ?? photos[0];

  function move(offset: number) {
    setIndex((current) => (current + offset + photos.length) % photos.length);
  }

  return (
    <section aria-labelledby="arrival-photos" className="space-y-4">
      <header className="flex items-center justify-between gap-4">
        <h3 id="arrival-photos" className="text-lg font-bold tracking-tight text-ink">
          Foto hari H
        </h3>
        <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
          {photos.length} foto
        </span>
      </header>

      <ul className={`grid gap-2.5 sm:gap-3 ${photos.length === 1 ? "max-w-sm grid-cols-1" : "grid-cols-2"} ${photos.length > 2 ? "lg:grid-cols-3" : ""}`}>
        {photos.map((photo, position) => (
          <li key={photo.id} className="min-w-0">
            <button
              type="button"
              aria-label={`Lihat foto ${position + 1} dari ${photos.length}`}
              aria-haspopup="dialog"
              onClick={() => {
                setIndex(position);
                viewer.current?.showModal();
              }}
              className="group relative block aspect-[4/5] w-full cursor-zoom-in overflow-hidden rounded-2xl bg-brand-50 text-white ring-1 ring-ink/10 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-brand-600 sm:aspect-[4/3]"
            >
              <Image
                src={photo.src}
                alt=""
                fill
                unoptimized
                className="object-cover object-[center_60%] motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
              />
              <span aria-hidden="true" className="absolute bottom-2.5 right-2.5 grid size-9 place-items-center rounded-full border border-white/25 bg-ink/65 text-xl backdrop-blur-sm sm:bottom-3 sm:right-3">
                ↗
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={viewer}
        aria-label="Preview foto hari H"
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-[#07111e] p-0 text-white backdrop:bg-[#07111e]"
        onKeyDown={(event) => {
          if (photos.length < 2) return;
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            move(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-4 px-4 py-4 sm:px-8">
          <header className="flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold">Foto hari H</p>
              <p aria-live="polite" className="text-xs tabular-nums text-white/70">
                {index + 1} dari {photos.length}
              </p>
            </div>
            <button type="button" autoFocus className={viewerButton} onClick={() => viewer.current?.close()}>
              Tutup
            </button>
          </header>
          {activePhoto && (
            <>
              <div className="relative min-h-[50dvh] flex-1 overflow-hidden rounded-2xl bg-black/20">
                <Image src={activePhoto.src} alt={`Foto kedatangan ${index + 1}`} fill unoptimized className="object-contain" />
              </div>
              <footer className="flex flex-wrap items-center justify-between gap-3">
                {photos.length > 1 && (
                  <div className="flex gap-2">
                    <button type="button" aria-label="Foto sebelumnya" className={viewerButton} onClick={() => move(-1)}>←</button>
                    <button type="button" aria-label="Foto berikutnya" className={viewerButton} onClick={() => move(1)}>→</button>
                  </div>
                )}
                <div className="ml-auto flex items-center gap-2">
                  <a href={activePhoto.src} target="_blank" rel="noopener noreferrer" className={viewerButton}>Buka asli ↗</a>
                  <form action={activePhoto.removeAction}>
                    <SubmitButton variant="danger" confirm="Hapus foto ini?">Hapus</SubmitButton>
                  </form>
                </div>
              </footer>
            </>
          )}
        </div>
      </dialog>
    </section>
  );
}
