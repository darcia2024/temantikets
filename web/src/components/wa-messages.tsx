"use client";

import { Fragment, useState } from "react";
import { messageCard } from "@/lib/og-links";
import { waLink } from "@/lib/wa-link";
import { CopyButton } from "./copy-button";
import { btn, SectionTitle, Textarea, WaButton } from "./ui";

export type WaMessage = { label: string; text: string };

/** *bold* and links, the way WhatsApp shows them. */
function Formatted({ text }: { text: string }) {
  return text.split(/(\*[^*\n]+\*|https?:\/\/\S+)/).map((part, i) =>
    /^\*[^*\n]+\*$/.test(part) ? (
      <strong key={i}>{part.slice(1, -1)}</strong>
    ) : /^https?:\/\//.test(part) ? (
      <span key={i} className="break-all text-brand-700 underline">
        {part}
      </span>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

/** Ready messages for an order: pick one, see it as the customer will, change a word, send it. */
export function WaMessages({
  messages,
  recipients,
  lacak,
}: {
  /** The one that fits the order's status best comes first. */
  messages: WaMessage[];
  recipients: { label: string; wa: string }[];
  /** Text under the picture of this order's tracking link. */
  lacak: { title: string; description: string };
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  // Kept with the template it started from, so an old edit never hides new order data.
  const [edit, setEdit] = useState<{ base: string; text: string } | null>(null);
  const current = messages.find((m) => m.label === picked) ?? messages[0];
  if (!current) return null;
  const text = edit?.base === current.text ? edit.text : current.text;
  const card = messageCard(text, lacak);

  return (
    <section aria-labelledby="pesan-wa">
      <div id="pesan-wa">
        <SectionTitle>Pesan WhatsApp</SectionTitle>
      </div>
      {messages.length > 1 && (
        <div role="group" aria-label="Pilih pesan" className="mb-3 flex flex-wrap gap-2">
          {messages.map((m) => (
            <button
              key={m.label}
              type="button"
              aria-pressed={m === current}
              onClick={() => {
                setPicked(m.label);
                setEditing(false);
              }}
              className={`min-h-11 cursor-pointer rounded-full px-4 text-sm font-medium transition-colors lg:min-h-9 ${
                m === current ? "bg-navy text-white" : "bg-brand-50 text-ink hover:bg-brand-100"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-brand-50 p-3 sm:p-5">
        {editing ? (
          <Textarea
            aria-label="Isi pesan"
            rows={16}
            value={text}
            onChange={(e) => setEdit({ base: current.text, text: e.target.value })}
          />
        ) : (
          <div className="max-w-md overflow-hidden rounded-xl bg-white p-1.5 text-sm text-ink">
            {card && (
              <div className="mb-2 overflow-hidden rounded-lg bg-brand-50">
                {/* eslint-disable-next-line @next/next/no-img-element -- the same picture WhatsApp fetches */}
                <img src={card.image} alt="Gambar link di WhatsApp" width={1200} height={630} className="h-auto w-full" />
                <div className="px-3 py-2">
                  <p className="font-semibold leading-snug">{card.title}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink/70">{card.description}</p>
                </div>
              </div>
            )}
            <p className="whitespace-pre-line px-2 pb-1.5 pt-1 leading-relaxed wrap-anywhere">
              <Formatted text={text} />
            </p>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {recipients.map((r) => (
            <WaButton key={r.label} href={waLink(r.wa, text)}>
              Kirim ke {r.label}
            </WaButton>
          ))}
          <CopyButton text={text} label="Salin pesan" />
          <button type="button" className={btn.secondary} onClick={() => setEditing(!editing)}>
            {editing ? "Lihat hasil" : "Ubah teks"}
          </button>
          {text !== current.text && (
            <button
              type="button"
              onClick={() => setEdit(null)}
              className="min-h-11 cursor-pointer px-2 text-sm font-semibold underline underline-offset-4"
            >
              Kembalikan teks asli
            </button>
          )}
        </div>
        {!card && (
          <p className="mt-3 text-xs text-ink/70">
            Pesan ini terkirim tanpa gambar. Gambar muncul kalau link pertamanya halaman lacak atau invoice.
          </p>
        )}
      </div>
    </section>
  );
}
