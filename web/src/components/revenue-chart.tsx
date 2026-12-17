"use client";

import { useState } from "react";
import { changePct, type Grain, type Measure, type Point, type RevenueSeries } from "@/lib/revenue-shared";

const GRAINS: { id: Grain; label: string; now: string; prev: string; count: string }[] = [
  { id: "hari", label: "Harian", now: "Hari ini", prev: "Kemarin", count: "30 hari terakhir" },
  { id: "minggu", label: "Mingguan", now: "Minggu ini", prev: "Minggu lalu", count: "12 minggu terakhir" },
  { id: "bulan", label: "Bulanan", now: "Bulan ini", prev: "Bulan lalu", count: "12 bulan terakhir" },
];
const MEASURES: { id: Measure; label: string; note: string }[] = [
  { id: "penjualan", label: "Penjualan", note: "nilai order, dari tanggal order dibuat" },
  { id: "uang", label: "Uang masuk", note: "uang diterima dikurangi refund, dari tanggal terima" },
];

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;

/** Axis and short labels: 0, 500 rb, 1,5 jt, 20 jt. */
function compact(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 1e9) return `${sign}${(a / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
  if (a >= 1e6) return `${sign}${(a / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (a >= 1e3) return `${sign}${Math.round(a / 1e3).toLocaleString("id-ID")} rb`;
  return `${sign}${Math.round(a)}`;
}

/** A clean top for the axis: 1, 2 or 5 times a power of ten, at or above the peak. */
function niceTop(peak: number): number {
  if (peak <= 0) return 1_000_000;
  const p = 10 ** Math.floor(Math.log10(peak));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= peak) return m * p;
  return 10 * p;
}

function Change({ pct, className = "" }: { pct: number | null; className?: string }) {
  if (pct == null) return <span className={className}>belum ada pembanding</span>;
  const r = Math.round(pct);
  if (r === 0) return <span className={className}>sama dengan sebelumnya</span>;
  return (
    <span className={className}>
      <span aria-hidden>{r > 0 ? "▲" : "▼"}</span> {r > 0 ? "naik" : "turun"} {Math.abs(r).toLocaleString("id-ID")}%
    </span>
  );
}

export function RevenueChart({ series }: { series: RevenueSeries }) {
  const [grain, setGrain] = useState<Grain>("hari");
  const [measure, setMeasure] = useState<Measure>("penjualan");
  const [hover, setHover] = useState<number | null>(null);

  const g = GRAINS.find((x) => x.id === grain)!;
  const m = MEASURES.find((x) => x.id === measure)!;
  const points: Point[] = series[grain][measure];
  const n = points.length;
  const cur = points[n - 1];
  const last = points[n - 2];
  const before = points[n - 3];
  const done = points.filter((p) => !p.current);
  const avg = done.length ? done.reduce((s, p) => s + p.value, 0) / done.length : 0;
  const peakValue = Math.max(...points.map((p) => p.value), 0);
  const peak = Math.max(peakValue, avg);
  const top = niceTop(peak);
  const ticks = [0, top / 2, top];
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / top) * 100))}%`;
  const labelEvery = grain === "hari" ? 5 : grain === "minggu" ? 2 : 1;
  const hovered = hover != null ? points[hover] : null;

  const tab = (on: boolean) =>
    `min-h-10 rounded-full px-4 text-sm font-semibold transition-colors ${
      on ? "bg-navy text-white" : "text-ink/75 hover:bg-brand-50"
    }`;

  return (
    <section aria-labelledby="tren-pendapatan">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 id="tren-pendapatan" className="text-lg font-bold lg:text-xl">
            Naik turun pendapatan
          </h2>
          <p className="text-sm text-ink/70">
            {m.label}, {g.count}: {m.note}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="Rentang waktu" className="flex gap-1 rounded-full bg-brand-50 p-1">
            {GRAINS.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={grain === x.id}
                onClick={() => {
                  setGrain(x.id);
                  setHover(null);
                }}
                className={tab(grain === x.id)}
              >
                {x.label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Yang dihitung" className="flex gap-1 rounded-full bg-brand-50 p-1">
            {MEASURES.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={measure === x.id}
                onClick={() => setMeasure(x.id)}
                className={tab(measure === x.id)}
              >
                {x.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-ink/70">{g.prev}</dt>
          <dd className="text-2xl font-bold tabular-nums lg:text-[1.75rem]">{rp(last.value)}</dd>
          <dd className="text-sm font-semibold text-brand-700">
            <Change pct={changePct(last.value, before.value)} />
            <span className="font-normal text-ink/65"> dari sebelumnya</span>
          </dd>
        </div>
        <div>
          <dt className="text-sm text-ink/70">{g.now} (masih berjalan)</dt>
          <dd className="text-2xl font-bold tabular-nums lg:text-[1.75rem]">{rp(cur.value)}</dd>
          <dd className="text-sm text-ink/65">{cur.title}</dd>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <dt className="text-sm text-ink/70">Rata-rata per {grain}</dt>
          <dd className="text-2xl font-bold tabular-nums lg:text-[1.75rem]">{rp(avg)}</dd>
          <dd className="text-sm text-ink/65">tanpa {g.now.toLowerCase()}</dd>
        </div>
      </dl>

      <div className="relative mt-6 pl-12">
        {/* Grid and axis: hairlines, recessive. */}
        <div className="pointer-events-none absolute inset-y-0 left-0 right-0 h-48 lg:h-56">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 flex translate-y-1/2 items-center" style={{ bottom: pct(t) }}>
              <span className="w-12 pr-2 text-right text-xs tabular-nums text-ink/60">{compact(t)}</span>
              <span className={`h-px flex-1 ${t === 0 ? "bg-ink/25" : "bg-ink/[0.07]"}`} />
            </div>
          ))}
        </div>

        <ol
          key={`${grain}-${measure}`}
          className="relative grid h-48 items-end lg:h-56"
          style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
          onPointerLeave={() => setHover(null)}
        >
          {points.map((p, i) => {
            const prev = points[i - 1];
            const isPeak = p.value > 0 && p.value === peakValue;
            const dim = hover != null && hover !== i;
            // Colour says the direction against the period before: blue up (or level), pink down.
            const down = !!prev && p.value < prev.value;
            const fill = p.current
              ? "bg-brand-300"
              : down
                ? hover === i
                  ? "bg-[#d9558a]"
                  : "bg-[#ec6fa0]"
                : hover === i
                  ? "bg-navy"
                  : "bg-brand-700";
            return (
              <li key={p.key} className="relative flex h-full items-end justify-center">
                <button
                  type="button"
                  onPointerEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  aria-label={`${p.title}: ${rp(p.value)}${p.current ? ", masih berjalan" : ""}`}
                  className="group absolute inset-0 flex items-end justify-center rounded-md outline-offset-2"
                >
                  {/* Pale track: shows the full scale, so a quiet day still has a place. */}
                  <span
                    className={`absolute bottom-0 h-full w-[min(78%,36px)] rounded-[3px] transition-colors duration-200 ${
                      hover === i ? "bg-brand-100" : "bg-brand-50"
                    }`}
                  />
                  <span
                    className={`relative block w-[min(78%,36px)] origin-bottom rounded-t-[3px] transition-[opacity,background-color] duration-200 motion-safe:animate-[bar-grow_700ms_cubic-bezier(0.22,1,0.36,1)_both] ${fill} ${
                      dim ? "opacity-45" : ""
                    }`}
                    style={{
                      height: p.value > 0 ? `max(4px, ${pct(p.value)})` : "0",
                      animationDelay: `${i * (300 / n)}ms`,
                    }}
                  />
                  {isPeak && hover == null && (
                    <span
                      className="absolute left-1/2 z-[1] -translate-x-1/2 whitespace-nowrap rounded-full bg-navy px-2 py-0.5 text-[11px] font-bold tabular-nums text-white motion-safe:animate-[pop_400ms_ease-out_500ms_both]"
                      style={{ bottom: `calc(${pct(p.value)} + 6px)` }}
                    >
                      {compact(p.value)}
                    </span>
                  )}
                </button>
                {hover === i && (
                  <div
                    role="tooltip"
                    className={`pointer-events-none absolute bottom-full z-10 mb-2 w-max max-w-56 rounded-xl bg-navy px-3 py-2 text-white shadow-lg ${
                      i < n / 3 ? "left-0" : i > (2 * n) / 3 ? "right-0" : "left-1/2 -translate-x-1/2"
                    }`}
                  >
                    <p className="text-base font-bold tabular-nums">{rp(p.value)}</p>
                    <p className="text-xs text-white/80">
                      {p.title}
                      {p.current ? " (berjalan)" : ""}
                    </p>
                    {prev && (
                      <p className="mt-0.5 text-xs font-semibold">
                        <Change pct={changePct(p.value, prev.value)} />
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {/* Average line sits over the bars, under the tooltip. */}
        {avg > 0 && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-48 lg:h-56">
            <div className="absolute left-12 right-0 flex translate-y-1/2 items-center" style={{ bottom: pct(avg) }}>
              <span className="flex-1 border-t-[1.5px] border-dashed border-ink/60" />
              <span className="ml-1.5 whitespace-nowrap rounded-full bg-white px-1.5 text-xs text-ink/75 max-sm:hidden">
                rata-rata {compact(avg)}
              </span>
            </div>
          </div>
        )}
        <ol
          aria-hidden
          className="mt-2 grid text-center text-xs text-ink/65"
          style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
        >
          {points.map((p, i) => (
            <li key={p.key} className={`whitespace-nowrap capitalize ${hover === i ? "font-bold text-ink" : ""}`}>
              {(n - 1 - i) % labelEvery === 0 ? p.label : ""}
            </li>
          ))}
        </ol>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink/75">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-[2px] bg-brand-700" /> Naik dari sebelumnya
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-[2px] bg-[#ec6fa0]" /> Turun dari sebelumnya
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="size-3 rounded-[2px] bg-brand-300" /> {g.now}, masih berjalan
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="w-4 border-t-[1.5px] border-dashed border-ink/60" /> Rata-rata
        </li>
      </ul>
      {!hovered && <p className="mt-1.5 text-xs text-ink/60">Sentuh atau arahkan ke batang untuk melihat angkanya.</p>}

      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold text-brand-700 underline underline-offset-4">
          Lihat dalam tabel
        </summary>
        <table className="mt-2 w-full max-w-xl text-sm">
          <thead>
            <tr className="border-b border-ink/40 text-ink/70">
              <th className="py-2 text-left font-medium">Periode</th>
              <th className="py-2 text-right font-medium">{m.label}</th>
              <th className="py-2 text-right font-medium">Perubahan</th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((p, i, arr) => (
              <tr key={p.key} className="border-b border-ink/10">
                <td className="py-2">
                  {p.title}
                  {p.current ? " (berjalan)" : ""}
                </td>
                <td className="py-2 text-right tabular-nums">{rp(p.value)}</td>
                <td className="py-2 text-right">
                  {arr[i + 1] ? <Change pct={changePct(p.value, arr[i + 1].value)} /> : "-"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
