"use client";

import { useEffect, useState } from "react";
import type { VoaTier } from "@/lib/settings";
import { airlineLogo, VOA_AIRLINES, VOA_AIRLINES_TEXT } from "@/lib/status";
import { earliestVisaArrival, VISA_SUBMISSION_RULE } from "@/lib/visa-policy";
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
      className={`min-w-0 rounded-2xl border border-ink/30 bg-white px-3 py-2 transition sm:px-4 sm:py-3 focus-within:border-navy focus-within:ring-1 focus-within:ring-navy ${className}`}
    >
      <span className="block text-xs text-ink/65">{label}</span>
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
    "grid h-7 w-7 shrink-0 place-items-center rounded-full ring-1 ring-ink/15 text-ink/80 transition hover:bg-brand-50 hover:text-brand-700 disabled:opacity-30";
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
  "mt-0.5 block w-full bg-transparent font-semibold tracking-tighter text-ink outline-none [color-scheme:light] sm:tracking-normal";

/** 2027-01-15 → 15/01/2027 */
const dmy = (iso: string) => iso.split("-").reverse().join("/");

/** Agent / referral code from ?ref=, remembered for later visits. */
function useRefCode(): string | null {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    let c: string | null = null;
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("ref");
      c = fromUrl ?? localStorage.getItem("tt_ref");
      c = c ? c.trim().toUpperCase() : null;
      if (c && !/^[A-Z0-9]{4,12}$/.test(c)) c = null;
      if (c && fromUrl) localStorage.setItem("tt_ref", c);
    } catch {}
    // Cookie too, so the Request form (rendered on the server) can fill in the code: 60 days.
    if (c)
      document.cookie = `tt_ref=${c}; path=/; max-age=${60 * 86400}; samesite=lax`;
    // Read once after mount: the page itself is static and cached.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCode(c);
  }, []);
  return code;
}

export function SearchBox({
  tiers,
  ownerWa,
  lacak,
  bundleDiscountUsd = 0,
}: {
  tiers: VoaTier[];
  ownerWa: string;
  lacak: (formData: FormData) => Promise<void>;
  bundleDiscountUsd?: number;
}) {
  const [tab, setTab] = useState<Tab>("tiket");
  const [roundTrip, setRoundTrip] = useState(false);
  const [from, setFrom] = useState<"CGK" | "CAI">("CGK");
  const [pax, setPax] = useState(1);
  const [withVoa, setWithVoa] = useState(false);
  const [voaPax, setVoaPax] = useState(1);
  const [arrive, setArrive] = useState("");
  const [voaAirline, setVoaAirline] = useState("");
  const [visaDateError, setVisaDateError] = useState(false);
  const minVisaArrival = earliestVisaArrival();
  const [bundle, setBundle] = useState(false);
  const ref = useRefCode();
  const refLine = ref ? [`Kode agen/ajakan: ${ref}`] : [];
  // Jakarta date, so the date picker doesn't block "today" in the early WIB morning.
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  }).format(new Date());
  const to: "CGK" | "CAI" = from === "CGK" ? "CAI" : "CGK";

  const tier = tiers.find(
    (t) => t.minPax <= voaPax && (t.maxPax ?? Infinity) >= voaPax,
  );
  const rate =
    tier?.rateUsd != null
      ? Math.max(0, tier.rateUsd - (bundle ? bundleDiscountUsd : 0))
      : null;
  const voaText = [
    "Assalamualaikum Temantiket, saya mau pesan Visa Munakhabat Mesir:",
    `Jumlah orang: ${voaPax}`,
    `Tiba di Kairo: ${arrive ? dmy(arrive) : "belum pasti"}`,
    `Maskapai: ${voaAirline || "belum ada tiket / belum pilih"}`,
    ...(bundle ? ["Paket hemat: tiket juga beli di Temantiket"] : []),
    ...(rate != null && tier
      ? [
          `Tarif di website: $${rate}/orang (${tier.label}${bundle ? ", paket hemat" : ""})`,
        ]
      : []),
    ...refLine,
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
    "inline-flex items-center justify-center gap-2 rounded-full bg-brand-300 px-7 py-3 font-semibold sm:py-3.5 text-navy transition-colors hover:bg-brand-200 lg:self-center";

  return (
    <div className="overflow-hidden rounded-3xl bg-white text-left text-ink">
      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Pilih layanan"
        className="flex gap-1 overflow-x-auto px-3 pt-3 [scrollbar-width:none] sm:px-6 sm:pt-6"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex min-h-10 shrink-0 sm:min-h-11 items-center gap-2 whitespace-nowrap rounded-full px-2.5 text-sm font-semibold transition-colors sm:px-5 sm:text-base ${
              tab === t.id ? "bg-navy text-white" : "text-ink/75 hover:bg-canvas hover:text-ink"
            }`}
          >
            <span className="hidden sm:block">
              <Svg d={t.icon} />
            </span>
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-3 sm:p-6">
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
                ...(withVoa
                  ? [
                      `Sekalian Visa Munakhabat Mesir (paket hemat${bundleDiscountUsd > 0 ? `, potongan $${bundleDiscountUsd}/orang` : ""})`,
                    ]
                  : []),
                ...refLine,
                "",
                withVoa
                  ? "Mohon info tiket dan visa Munakhabat dengan pendampingan Mandub."
                  : "Mohon info pilihan maskapai dan harganya.",
              ];
              window.location.href = `https://wa.me/${ownerWa}?text=${encodeURIComponent(lines.join("\n"))}`;
            }}
          >
            <div className="mb-2 flex gap-1 sm:mb-4 sm:gap-2" role="radiogroup">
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
                      ? "bg-brand-100 font-semibold text-navy"
                      : "text-ink/75 hover:bg-ink/[0.03]"
                  }`}
                >
                  {o.l}
                </button>
              ))}
            </div>
            <div className="grid gap-2 sm:gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(150px,1.1fr)_auto]">
              <div className="relative grid grid-cols-2 gap-2 sm:gap-3">
                {[from, to].map((code, i) => (
                  <Box key={i} label={i === 0 ? "Dari" : "Ke"} className={i === 1 ? "pl-6 sm:pl-7" : ""}>
                    <span className="mt-0.5 block truncate font-semibold">
                      {CITY[code].city}
                    </span>
                    <span className="block truncate text-xs text-ink/65">
                      {CITY[code].airport}
                    </span>
                  </Box>
                ))}
                <button
                  type="button"
                  onClick={() => setFrom(to)}
                  aria-label="Tukar asal dan tujuan"
                  className="absolute left-1/2 top-1/2 grid h-9 w-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-navy text-white ring-4 ring-white transition hover:rotate-180"
                >
                  <Svg d={ICON.swap} size={16} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:contents">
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
                      className="mt-0.5 block text-left text-sm text-ink/60 hover:text-brand-700"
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
            <div className="mt-3 flex flex-col gap-1.5 sm:mt-4 sm:flex-row sm:gap-2 sm:items-center sm:justify-between">
              {to === "CAI" ? (
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={withVoa}
                    onChange={(e) => setWithVoa(e.target.checked)}
                    className="h-4 w-4 accent-brand-600"
                  />
                  <span>
                    Sekalian Visa Munakhabat Mesir
                    {bundleDiscountUsd > 0 && (
                      <span className="ml-1.5 inline-block whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                        hemat ${bundleDiscountUsd}/orang
                      </span>
                    )}
                    {withVoa && (
                      <span className="mt-0.5 block text-xs text-ink/65">
                        Tiket dicarikan dari {VOA_AIRLINES_TEXT}.
                      </span>
                    )}
                  </span>
                </label>
              ) : (
                <span />
              )}
              <p className="text-xs text-ink/65 sm:text-sm">
                Membuka WhatsApp Temantiket dengan detail perjalananmu.
              </p>
            </div>
          </form>
        )}

        {tab === "voa" && (
          <div>
            <div className="grid gap-2 sm:gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1.3fr)_auto]">
              <Box label="Maskapai">
                <input
                  type="text"
                  list="visa-airline-suggestions"
                  placeholder="Semua maskapai"
                  value={voaAirline}
                  onChange={(e) => setVoaAirline(e.target.value)}
                  aria-label="Maskapai penerbangan ke Kairo"
                  className={`${dateInput} cursor-pointer`}
                />
                <datalist id="visa-airline-suggestions">
                  {VOA_AIRLINES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </datalist>
              </Box>
              <Box label="Tiba di Kairo (perkiraan)">
                <input
                  type="date"
                  min={minVisaArrival}
                  value={arrive}
                  onChange={(e) => { setArrive(e.target.value); setVisaDateError(false); }}
                  aria-invalid={visaDateError}
                  aria-describedby="visa-submission-rule"
                  className={dateInput}
                  aria-label="Tanggal tiba di Kairo"
                />
              </Box>
              <Pax value={voaPax} onChange={setVoaPax} label="Jumlah orang" />
              <div className="flex items-center justify-between gap-3 rounded-2xl bg-brand-100 px-4 py-2.5">
                <div>
                  <span className="block text-xs text-ink/65">
                    {tier ? `Paket ${tier.label.toLowerCase()}` : "Tarif"}
                    {bundle && rate != null && " · hemat"}
                  </span>
                  <span className="block text-xl font-bold text-brand-700">
                    {bundle && rate != null && tier?.rateUsd != null && (
                      <span className="mr-1.5 text-sm font-medium text-ink/60 line-through">
                        ${tier.rateUsd}
                      </span>
                    )}
                    {rate != null ? `$${rate}` : "Nego"}
                    {rate != null && (
                      <span className="text-sm font-medium text-ink/65">
                        {" "}
                        / orang
                      </span>
                    )}
                  </span>
                </div>
                {rate != null && voaPax > 1 && (
                  <span className="text-right text-xs text-ink/65">
                    Total
                    <span className="block text-base font-semibold text-ink">
                      ${rate * voaPax}
                    </span>
                  </span>
                )}
              </div>
              <a href={voaHref} className={submit} onClick={(e) => { if (arrive && arrive < earliestVisaArrival()) { e.preventDefault(); setVisaDateError(true); } }}>
                Pesan via WhatsApp
              </a>
            </div>
            <div className="mt-3 flex flex-col gap-1.5 sm:mt-4 sm:flex-row sm:gap-2 sm:items-center sm:justify-between">
              {bundleDiscountUsd > 0 ? (
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={bundle}
                    onChange={(e) => setBundle(e.target.checked)}
                    className="h-4 w-4 accent-brand-600"
                  />
                  <span>
                    Tiket juga beli di Temantiket
                    <span className="ml-1.5 inline-block whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      paket hemat −${bundleDiscountUsd}/orang
                    </span>
                  </span>
                </label>
              ) : (
                <span />
              )}
              <p className="hidden text-sm text-ink/65 sm:block">
                Pengajuan paling lambat H-5 sebelum tiba di Mesir. DP 50%, pendampingan Mandub di Kairo.
              </p>
            </div>
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm text-ink/80">
              <span className="mt-0.5 shrink-0 text-brand-700">
                <Svg
                  d="M12 8v4m0 4h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
                  size={16}
                />
              </span>
              <span>
                Visa Munakhabat dapat diproses untuk{" "}
                <b className="font-semibold text-ink">{VOA_AIRLINES_TEXT}</b>.
                Belum punya tiket? Centang paket hemat, kami carikan sekalian.
                <span className="mt-2 flex flex-wrap gap-1.5">
                  {VOA_AIRLINES.map((a) => (
                    <span
                      key={a}
                      className="grid h-8 w-[76px] place-items-center rounded-lg bg-white px-1.5 ring-1 ring-ink/10"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- external logo service */}
                      <img
                        src={airlineLogo(a)}
                        alt={a}
                        width={240}
                        height={80}
                        loading="lazy"
                        className="h-6 w-auto max-w-full object-contain"
                      />
                    </span>
                  ))}
                </span>
              </span>
            </p>
            <p id="visa-submission-rule" role={visaDateError ? "alert" : undefined} className={`mt-3 text-sm ${visaDateError ? "font-semibold text-red-700" : "text-ink/70"}`}>{VISA_SUBMISSION_RULE}</p>
          </div>
        )}

        {tab === "lacak" && (
          <form action={lacak}>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Box label="Kode order dari WhatsApp">
                <input
                  name="kode"
                  required
                  placeholder="VOA-DES26-003 / TIKET-DES26-007"
                  autoCapitalize="characters"
                  aria-label="Kode order"
                  className="mt-0.5 block w-full bg-transparent font-semibold uppercase text-ink outline-none placeholder:font-normal placeholder:normal-case placeholder:text-ink/50"
                />
              </Box>
              <button type="submit" className={submit}>
                <Svg d={ICON.search} />
                Lacak
              </button>
            </div>
            <p className="mt-4 text-sm text-ink/65">
              Untuk yang sudah pesan Visa Munakhabat Mesir atau tiketnya sudah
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
