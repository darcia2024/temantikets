"use client";

import { useState } from "react";
import type { VoaTier } from "@/lib/settings";

type Tab = "tiket" | "voa" | "lacak";

const CITY = {
  CGK: { city: "Jakarta", airport: "CGK · Soekarno-Hatta" },
  CAI: { city: "Kairo", airport: "CAI · Cairo International" },
};

function Svg({ d, size = 18 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

const ICON = {
  plane:
    "M10.5 21v-2.5L13 17v-4l8 2.5V13l-8-5V3.5a1.5 1.5 0 0 0-3 0V8l-8 5v2.5l8-2.5v4l2.5 1.5V21l-2-.5Z",
  gate: "M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M4 21h16M9 21v-6h6v6M9 8h6",
  search: "m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z",
  swap: "M7 4 3 8l4 4M3 8h14m0 12 4-4-4-4m4 4H7",
  minus: "M5 12h14",
  plus: "M12 5v14M5 12h14",
};

function Box({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`min-w-0 rounded-xl border border-ink/10 bg-white px-3 py-2.5 sm:px-4 transition focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100 ${className}`}
    >
      <span className="block text-xs text-ink/50">{label}</span>
      {children}
    </div>
  );
}

function Pax({
  value,
  onChange,
  label = "Penumpang",
}: {
  value: number;
  onChange: (n: number) => void;
  label?: string;
}) {
  const btn =
    "grid h-7 w-7 shrink-0 place-items-center rounded-full ring-1 ring-ink/15 text-ink/70 transition hover:bg-brand-50 hover:text-brand-700 disabled:opacity-30";
  return (
    <Box label={label}>
      <div className="mt-0.5 flex items-center justify-between gap-2">
        <button
          type="button"
          className={btn}
          onClick={() => onChange(Math.max(1, value - 1))}
          disabled={value <= 1}
          aria-label="Kurangi"
        >
          <Svg d={ICON.minus} size={14} />
        </button>
        <span className="whitespace-nowrap font-semibold tabular-nums">
          {value} orang
        </span>
        <button
          type="button"
          className={btn}
          onClick={() => onChange(Math.min(99, value + 1))}
          aria-label="Tambah"
        >
          <Svg d={ICON.plus} size={14} />
        </button>
      </div>
    </Box>
  );
}

const dateInput =
  "mt-0.5 block w-full bg-transparent font-semibold text-ink outline-none [color-scheme:light]";

/** 2027-01-15 → 15/01/2027 */
const dmy = (iso: string) => iso.split("-").reverse().join("/");

export function SearchBox({
  tiers,
  ownerWa,
  lacak,
}: {
  tiers: VoaTier[];
  ownerWa: string;
  lacak: (formData: FormData) => Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>("tiket");
  const [roundTrip, setRoundTrip] = useState(false);
  const [from, setFrom] = useState<"CGK" | "CAI">("CGK");
  const [pax, setPax] = useState(1);
  const [voaPax, setVoaPax] = useState(1);
  const [arrive, setArrive] = useState("");
  const today = new Date().toISOString().slice(0, 10);
  const to: "CGK" | "CAI" = from === "CGK" ? "CAI" : "CGK";

  const tier = tiers.find(
    (t) => t.minPax <= voaPax && (t.maxPax ?? Infinity) >= voaPax,
  );
  const voaText = [
    "Assalamualaikum Temantiket, saya mau pesan VOA Mesir Express:",
    `Jumlah orang: ${voaPax}`,
    `Tiba di Kairo: ${arrive ? dmy(arrive) : "belum pasti"}`,
    ...(tier?.rateUsd != null
      ? [`Tarif di website: $${tier.rateUsd}/orang (${tier.label})`]
      : []),
    "",
    "Mohon info langkah selanjutnya.",
  ].join("\n");
  const voaHref = `https://wa.me/${ownerWa}?text=${encodeURIComponent(voaText)}`;

  const tabs: { id: Tab; label: string; icon: string }[] = [
    { id: "tiket", label: "Tiket pesawat", icon: ICON.plane },
    { id: "voa", label: "VOA Express", icon: ICON.gate },
    { id: "lacak", label: "Lacak", icon: ICON.search },
  ];

  const submit =
    "inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-7 py-3.5 font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 active:scale-[0.98]";

  return (
    <div className="overflow-hidden rounded-2xl bg-white text-left text-ink shadow-2xl shadow-ink/15 ring-1 ring-ink/5">
      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Pilih layanan"
        className="flex overflow-x-auto border-b border-ink/5 [scrollbar-width:none]"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3.5 py-4 text-sm font-medium transition sm:gap-2 sm:px-6 ${
              tab === t.id ? "text-brand-700" : "text-ink/60 hover:text-ink"
            }`}
          >
            <span className="hidden sm:block">
              <Svg d={t.icon} />
            </span>
            {t.label}
            {tab === t.id && (
              <span className="absolute inset-x-4 bottom-0 h-[3px] rounded-t-full bg-brand-600" />
            )}
          </button>
        ))}
      </div>

      <div className="p-4 sm:p-6">
        {tab === "tiket" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const depart = String(fd.get("departDate") ?? "");
              const back = String(fd.get("returnDate") ?? "");
              const lines = [
                "Assalamualaikum Temantiket, saya mau cari tiket pesawat:",
                `Rute: ${CITY[from].city} (${from}) → ${CITY[to].city} (${to})`,
                `Jenis: ${roundTrip ? "Pulang-pergi" : "Sekali jalan"}`,
                `Berangkat: ${dmy(depart)}`,
                ...(roundTrip && back ? [`Pulang: ${dmy(back)}`] : []),
                `Penumpang: ${pax} orang`,
                "",
                "Mohon info pilihan maskapai dan harganya.",
              ];
              window.location.href = `https://wa.me/${ownerWa}?text=${encodeURIComponent(lines.join("\n"))}`;
            }}
          >
            <div className="mb-4 flex gap-2" role="radiogroup">
              {[
                { v: false, l: "Sekali jalan" },
                { v: true, l: "Pulang-pergi" },
              ].map((o) => (
                <button
                  key={o.l}
                  type="button"
                  role="radio"
                  aria-checked={roundTrip === o.v}
                  onClick={() => setRoundTrip(o.v)}
                  className={`rounded-full px-4 py-1.5 text-sm transition ${
                    roundTrip === o.v
                      ? "bg-brand-50 font-medium text-brand-700 ring-1 ring-brand-200"
                      : "text-ink/60 hover:bg-ink/[0.03]"
                  }`}
                >
                  {o.l}
                </button>
              ))}
            </div>
            <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(150px,1.1fr)_auto]">
              <div className="relative grid grid-cols-2 gap-3">
                {[from, to].map((code, i) => (
                  <Box key={i} label={i === 0 ? "Dari" : "Ke"}>
                    <span className="mt-0.5 block truncate font-semibold">
                      {CITY[code].city}
                    </span>
                    <span className="block truncate text-xs text-ink/50">
                      {CITY[code].airport}
                    </span>
                  </Box>
                ))}
                <button
                  type="button"
                  onClick={() => setFrom(to)}
                  aria-label="Tukar asal dan tujuan"
                  className="absolute left-1/2 top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-brand-700 shadow-md ring-1 ring-ink/10 transition hover:rotate-180"
                >
                  <Svg d={ICON.swap} size={16} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 lg:contents">
                <Box label="Berangkat">
                  <input
                    type="date"
                    name="departDate"
                    min={today}
                    required
                    className={dateInput}
                    aria-label="Tanggal berangkat"
                  />
                </Box>
                <Box
                  label="Pulang"
                  className={roundTrip ? "" : "bg-ink/[0.02]"}
                >
                  {roundTrip ? (
                    <input
                      type="date"
                      name="returnDate"
                      min={today}
                      required
                      className={dateInput}
                      aria-label="Tanggal pulang"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRoundTrip(true)}
                      className="mt-0.5 block text-left text-sm text-ink/45 hover:text-brand-700"
                    >
                      + Tambah
                    </button>
                  )}
                </Box>
              </div>
              <Pax value={pax} onChange={setPax} />
              <button type="submit" className={submit}>
                <Svg d={ICON.search} />
                Cari tiket
              </button>
            </div>
            <p className="mt-4 text-sm text-ink/55">
              Tombol ini membuka WhatsApp Temantiket dengan detail perjalananmu.
              Kami kirim pilihan maskapai dan harga terbaru.
            </p>
          </form>
        )}

        {tab === "voa" && (
          <div>
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto]">
              <Box label="Tiba di Kairo (perkiraan)">
                <input
                  type="date"
                  min={today}
                  value={arrive}
                  onChange={(e) => setArrive(e.target.value)}
                  className={dateInput}
                  aria-label="Tanggal tiba di Kairo"
                />
              </Box>
              <Pax value={voaPax} onChange={setVoaPax} label="Jumlah orang" />
              <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-50 px-4 py-2.5">
                <div>
                  <span className="block text-xs text-ink/55">
                    {tier ? `Paket ${tier.label.toLowerCase()}` : "Tarif"}
                  </span>
                  <span className="block text-xl font-bold text-brand-700">
                    {tier?.rateUsd != null ? `$${tier.rateUsd}` : "Nego"}
                    {tier?.rateUsd != null && (
                      <span className="text-sm font-medium text-ink/55">
                        {" "}
                        / orang
                      </span>
                    )}
                  </span>
                </div>
                {tier?.rateUsd != null && voaPax > 1 && (
                  <span className="text-right text-xs text-ink/55">
                    Total
                    <span className="block text-base font-semibold text-ink">
                      ${tier.rateUsd * voaPax}
                    </span>
                  </span>
                )}
              </div>
              <a href={voaHref} className={submit}>
                Pesan via WhatsApp
              </a>
            </div>
            <p className="mt-4 text-sm text-ink/55">
              OK to Board 3-4 hari kerja, DP 50%, Mandub menunggu di gate
              kedatangan Bandara Kairo.
            </p>
          </div>
        )}

        {tab === "lacak" && (
          <form action={lacak}>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Box label="Kode order dari WhatsApp">
                <input
                  name="kode"
                  required
                  placeholder="VOA-2611-AB3K / TT-2611-AB3K"
                  autoCapitalize="characters"
                  aria-label="Kode order"
                  className="mt-0.5 block w-full bg-transparent font-semibold uppercase text-ink outline-none placeholder:font-normal placeholder:normal-case placeholder:text-ink/35"
                />
              </Box>
              <button type="submit" className={submit}>
                <Svg d={ICON.search} />
                Lacak
              </button>
            </div>
            <p className="mt-4 text-sm text-ink/55">
              Untuk yang sudah pesan VOA Mesir Express atau tiketnya sudah
              issued. Punya akun?{" "}
              <a href="/akun" className="font-medium text-brand-700 underline">
                Buka Akun saya
              </a>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
