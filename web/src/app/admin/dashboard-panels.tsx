import Link from "next/link";
import {
  cashInByMonth,
  delta,
  monthKpi,
  recentActivity,
  topAgents,
} from "@/lib/dashboard";
import { monthRange, shiftMonth } from "@/lib/reports";
import { getSettings } from "@/lib/settings";
import { fmtDateTime } from "@/lib/time";
import { OpsBoards } from "./ops-boards";

const rp = (n: number) => `Rp${Math.round(n).toLocaleString("id-ID")}`;
const rpShort = (n: number) =>
  Math.abs(n) >= 1e9
    ? `Rp${(n / 1e9).toFixed(1).replace(".", ",")} M`
    : Math.abs(n) >= 1e6
      ? `Rp${(n / 1e6).toFixed(1).replace(".", ",")} jt`
      : rp(n);

function Delta({ v }: { v: number | null }) {
  if (v == null)
    return <span className="text-xs text-ink/35">— vs bulan lalu</span>;
  const up = v >= 0;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${up ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}
    >
      {up ? "▲" : "▼"} {Math.abs(v)}%
      <span className="font-normal text-ink/40"> vs bln lalu</span>
    </span>
  );
}

function Kpi({
  label,
  value,
  sub,
  d,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  d: number | null;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl p-5 ring-1 ${accent ? "bg-[linear-gradient(140deg,#0b2240_0%,#0b3f66_60%,#2a83b4_100%)] text-white ring-transparent" : "bg-white ring-ink/5"}`}
    >
      <p
        className={`text-xs font-medium uppercase tracking-[0.08em] ${accent ? "text-white/60" : "text-ink/45"}`}
      >
        {label}
      </p>
      <p className="mt-2 text-[1.7rem] font-semibold leading-none tracking-tight">
        {value}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {accent ? (
          d == null ? (
            <span className="text-xs text-white/50">— vs bulan lalu</span>
          ) : (
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-medium">
              {d >= 0 ? "▲" : "▼"} {Math.abs(d)}% vs bln lalu
            </span>
          )
        ) : (
          <Delta v={d} />
        )}
        {sub && (
          <span
            className={`text-xs ${accent ? "text-white/60" : "text-ink/45"}`}
          >
            {sub}
          </span>
        )}
      </div>
    </div>
  );
}

/** Desktop-only ERP overview: KPIs, money chart, agent ranking and activity. */
export async function DashboardPanels() {
  const settings = await getSettings();
  const { ym } = monthRange(undefined);
  const prev = shiftMonth(ym, -1);
  const [now, before, chart, agents, activity] = await Promise.all([
    monthKpi(ym, settings.rates),
    monthKpi(prev, settings.rates),
    cashInByMonth(ym, 6, settings.rates),
    topAgents(ym, settings.rates),
    recentActivity(8),
  ]);
  const peak = Math.max(1, ...chart.map((c) => c.total));
  const marginPct = now.ticketRevenue
    ? Math.round((now.ticketMargin / now.ticketRevenue) * 100)
    : null;

  return (
    <div className="mb-6 hidden space-y-4 lg:block">
      <div className="grid grid-cols-4 gap-4">
        <Kpi
          accent
          label="Uang masuk bulan ini"
          value={rpShort(now.cashIn)}
          d={delta(now.cashIn, before.cashIn)}
        />
        <Kpi
          label="Margin tiket"
          value={rpShort(now.ticketMargin)}
          sub={marginPct != null ? `${marginPct}% dari omzet` : undefined}
          d={delta(now.ticketMargin, before.ticketMargin)}
        />
        <Kpi
          label="Tiket terjual"
          value={String(now.tickets)}
          sub={`omzet ${rpShort(now.ticketRevenue)}`}
          d={delta(now.tickets, before.tickets)}
        />
        <Kpi
          label="VOA (orang)"
          value={String(now.voaPax)}
          sub={`≈ ${rpShort(now.voaIdr)}`}
          d={delta(now.voaPax, before.voaPax)}
        />
      </div>

      <OpsBoards />

      <div className="grid grid-cols-3 gap-4">
        {/* Money chart */}
        <div className="col-span-2 rounded-2xl bg-white p-5 ring-1 ring-ink/5">
          <div className="flex items-start justify-between">
            <div>
              <p className="font-semibold">Uang masuk</p>
              <p className="text-xs text-ink/45">
                6 bulan terakhir, semua mata uang dalam Rupiah
              </p>
            </div>
            <Link
              href="/admin/laporan"
              className="rounded-lg px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50"
            >
              Laporan lengkap →
            </Link>
          </div>
          <div className="mt-5 grid h-48 grid-cols-6 items-end gap-4 border-b border-ink/10 pb-0">
            {chart.map((c, i) => {
              const h = Math.max(c.total > 0 ? 4 : 1.5, (c.total / peak) * 100);
              const current = i === chart.length - 1;
              return (
                <div
                  key={c.key}
                  className="group flex h-full flex-col items-center justify-end gap-1.5"
                >
                  <span
                    className={`text-[11px] font-medium ${current ? "text-brand-700" : "text-ink/45"}`}
                  >
                    {c.total ? rpShort(c.total) : ""}
                  </span>
                  <div
                    className={`w-full max-w-14 rounded-t-lg transition-all ${current ? "bg-[linear-gradient(180deg,#2a83b4,#0b3f66)]" : "bg-ink/[0.08] group-hover:bg-ink/15"}`}
                    style={{ height: `${h}%` }}
                    title={`${c.label}: ${rp(c.total)}`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2 grid grid-cols-6 gap-4 text-center text-xs text-ink/45">
            {chart.map((c) => (
              <span key={c.key}>{c.label}</span>
            ))}
          </div>
        </div>

        {/* Agent ranking */}
        <div className="rounded-2xl bg-white p-5 ring-1 ring-ink/5">
          <div className="flex items-center justify-between">
            <p className="font-semibold">Agen terbaik bulan ini</p>
            <Link
              href="/admin/pantau?t=agen"
              className="text-xs font-medium text-brand-700 hover:underline"
            >
              Semua
            </Link>
          </div>
          {agents.length === 0 ? (
            <p className="mt-6 text-sm text-ink/45">
              Belum ada komisi agen bulan ini.
            </p>
          ) : (
            <ol className="mt-4 space-y-3">
              {agents.map((a, i) => (
                <li key={a.id} className="flex items-center gap-3">
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${i === 0 ? "bg-amber-100 text-amber-800" : "bg-ink/[0.05] text-ink/60"}`}
                  >
                    {i + 1}
                  </span>
                  <Link
                    href={`/admin/customer/${a.id}`}
                    className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
                  >
                    {a.name}
                  </Link>
                  <span className="text-right text-xs">
                    <span className="block font-semibold">
                      {rpShort(a.idr)}
                    </span>
                    <span className="text-ink/45">{a.orders} order</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {/* Activity */}
      <div className="rounded-2xl bg-white ring-1 ring-ink/5">
        <div className="flex items-center justify-between px-5 pt-4">
          <p className="font-semibold">Aktivitas terbaru</p>
          <Link
            href="/admin/audit"
            className="text-xs font-medium text-brand-700 hover:underline"
          >
            Audit log →
          </Link>
        </div>
        {activity.length === 0 ? (
          <p className="px-5 py-6 text-sm text-ink/45">Belum ada aktivitas.</p>
        ) : (
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="border-b border-ink/5 text-left text-xs uppercase tracking-[0.06em] text-ink/40">
                <th className="px-5 py-2 font-medium">Waktu</th>
                <th className="px-5 py-2 font-medium">Oleh</th>
                <th className="px-5 py-2 font-medium">Data</th>
                <th className="px-5 py-2 font-medium">Perubahan</th>
              </tr>
            </thead>
            <tbody>
              {activity.map((a) => (
                <tr
                  key={a.id}
                  className="border-b border-ink/5 last:border-0 hover:bg-ink/[0.02]"
                >
                  <td className="whitespace-nowrap px-5 py-2.5 text-ink/55">
                    {fmtDateTime(a.at)}
                  </td>
                  <td className="px-5 py-2.5">
                    <span className="rounded-full bg-ink/[0.05] px-2 py-0.5 text-xs capitalize">
                      {a.who}
                    </span>
                  </td>
                  <td className="px-5 py-2.5 font-medium">
                    {a.href ? (
                      <Link href={a.href} className="hover:underline">
                        {a.what}
                      </Link>
                    ) : (
                      a.what
                    )}
                  </td>
                  <td className="px-5 py-2.5 text-ink/60">{a.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
