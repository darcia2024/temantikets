"use client";

import { useState } from "react";

const BTN =
  "inline-flex h-10 items-center rounded-full bg-brand-300 px-4 text-sm font-semibold text-navy transition hover:bg-brand-200 active:scale-95 disabled:opacity-60";

/**
 * Share the poster picture with its caption. Phones that can share files open the
 * share sheet (WhatsApp status, IG, groups). Elsewhere WhatsApp opens with the text,
 * and the poster can be saved from the link next to it.
 */
export function PosterShare({ token, text, name }: { token: string | null; text: string; name: string }) {
  const [busy, setBusy] = useState(false);
  const wa = `https://wa.me/?text=${encodeURIComponent(text)}`;

  async function share() {
    if (!token) {
      window.open(wa, "_blank", "noopener");
      return;
    }
    setBusy(true);
    try {
      const blob = await fetch(`/f/${token}`).then((r) => r.blob());
      const file = new File([blob], `${name}.${blob.type.split("/")[1] ?? "jpg"}`, { type: blob.type });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text });
        return;
      }
      window.open(wa, "_blank", "noopener");
    } catch (e) {
      // Closing the share sheet is not an error worth showing.
      if (!(e instanceof DOMException && e.name === "AbortError")) window.open(wa, "_blank", "noopener");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={share} disabled={busy} className={BTN}>
        {busy ? "Menyiapkan…" : token ? "Bagikan poster" : "Bagikan ke WA"}
      </button>
      {token && (
        <a href={`/f/${token}`} download={name} className="text-sm font-semibold text-brand-800 underline underline-offset-4">
          Simpan poster
        </a>
      )}
    </div>
  );
}