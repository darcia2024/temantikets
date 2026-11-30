import Link from "next/link";
import { and, asc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { routeTimeZone, TZ_CAIRO } from "@/lib/time";

type Tone = "amber" | "green" | "cyan" | "blue" | "violet" | "red" | "gray";
const toneClass: Record<Tone, string> = {
  // On the dark board: white solid = urgent, light blue solid = attention, outlines = fine.
  red: "bg-white text-ink ring-white",
  amber: "bg-sky-brand text-ink ring-sky-brand",
  cyan: "bg-sky-brand/20 text-sky-brand ring-sky-brand/50",
  blue: "bg-white/10 text-white ring-white/25",
  violet: "bg-sky-brand/10 text-sky-brand ring-sky-brand/30",
  green: "bg-transparent text-white ring-white/60",
  gray: "bg-transparent text-white/40 ring-white/10",
};

const HOUR = 3_600_000;

function when(d: Date | null, tz: string) {
  if (!d) return { date: "—", time: "--:--" };
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    day: "2-digit",
    month: "short",
  })
    .format(d)
    .toUpperCase();
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
  return { date, time };
}

function Status({ label, tone }: { label: string; tone: Tone }) {
  return (
    <span
      className={`inline-block rounded px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.08em] ring-1 ${toneClass[tone]}`}
    >
      {label}
    </span>
  );
}

function Board({
  title,
  sub,
  icon,
  children,
  empty,
}: {
  title: string;
  sub: string;
  icon: "dep" | "arr";
  children: React.ReactNode;
  empty: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-2xl bg-[#0a1628] text-white ring-1 ring-black/20">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-amber-400 text-[#0a1628]">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden
              className={icon === "arr" ? "rotate-90" : ""}
            >
              <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5Z" />
            </svg>
          </span>
          <div>
            <p className="font-mono text-sm font-bold tracking-[0.18em] text-amber-300">
              {title}
            </p>
            <p className="text-[11px] text-white/45">{sub}</p>
          </div>
        </div>
        <span className="font-mono text-[10px] tracking-[0.15em] text-white/35">
          7 HARI
        </span>
      </div>
      {empty ? (
        <p className="px-4 py-8 text-center font-mono text-xs tracking-wide text-white/35">
          — TIDAK ADA JADWAL —
        </p>
      ) : (
        children
      )}
    </div>
  );
}

const th =
  "px-3 py-2 text-left font-mono text-[10px] font-semibold tracking-[0.15em] text-white/40";
const td = "px-3 py-2.5";

/** Airport-style departure and arrival boards for the coming week. */
export async function OpsBoards() {
  const db = await getDb();
  const now = new Date();
  const from = new Date(now.getTime() - 6 * HOUR);
  const to = new Date(now.getTime() + 7 * 24 * HOUR);

  const [deps, arrs] = await Promise.all([
    db
      .select({
        b: schema.bookings,
        name: schema.customers.name,
        pax: sql<number>`(select count(*)::int from ${schema.bookingPassengers} bp where bp.booking_id = ${schema.bookings.id})`,
      })
      .from(schema.bookings)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.bookings.customerId),
      )
      .where(
        and(
          inArray(schema.bookings.status, [
            "hold",
            "dibayar",
            "issued",
            "berangkat",
            "perubahan",
          ]),
          gte(schema.bookings.departAt, from),
          lte(schema.bookings.departAt, to),
        ),
      )
      .orderBy(asc(schema.bookings.departAt))
      .limit(12),
    db
      .select({ v: schema.voaOrders, name: schema.customers.name })
      .from(schema.voaOrders)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.voaOrders.customerId),
      )
      .where(
        and(
          inArray(schema.voaOrders.status, [
            "konfirmasi",
            "dokumen",
            "dp",
            "otb_terbit",
            "lunas",
            "dijemput",
          ]),
          gte(schema.voaOrders.arrivalAt, from),
          lte(schema.voaOrders.arrivalAt, to),
        ),
      )
      .orderBy(asc(schema.voaOrders.arrivalAt))
      .limit(12),
  ]);

  const depStatus = (
    b: (typeof deps)[number]["b"],
  ): { label: string; tone: Tone } => {
    const left = (b.departAt?.getTime() ?? 0) - now.getTime();
    if (b.status === "hold") return { label: "HOLD", tone: "amber" };
    if (b.status === "dibayar") return { label: "PAID · ISSUE", tone: "blue" };
    if (b.status === "perubahan") return { label: "CHANGE", tone: "violet" };
    if (left < 0 || b.status === "berangkat")
      return { label: "DEPARTED", tone: "gray" };
    if (left < 24 * HOUR) return { label: "CHECK-IN", tone: "cyan" };
    return { label: "CONFIRMED", tone: "green" };
  };
  const arrStatus = (
    v: (typeof arrs)[number]["v"],
  ): { label: string; tone: Tone } => {
    const left = (v.arrivalAt?.getTime() ?? 0) - now.getTime();
    if (["konfirmasi", "dokumen", "dp"].includes(v.status))
      return { label: "OTB PENDING", tone: left < 72 * HOUR ? "red" : "amber" };
    if (v.mandubStatus === "menunggu_gate")
      return { label: "AT GATE", tone: "cyan" };
    if (v.mandubStatus === "voa_beres")
      return { label: "VOA DONE", tone: "green" };
    if (v.mandubStatus === "keluar") return { label: "EXITED", tone: "gray" };
    if (left < 24 * HOUR) return { label: "AWAIT MANDUB", tone: "amber" };
    return { label: "SCHEDULED", tone: "blue" };
  };

  return (
    <div className="grid grid-cols-2 gap-4">
      <Board
        title="DEPARTURES"
        sub="Keberangkatan customer · jam lokal bandara asal"
        icon="dep"
        empty={deps.length === 0}
      >
        <table className="w-full">
          <thead>
            <tr className="border-b border-white/[0.06]">
              <th className={th}>TIME</th>
              <th className={th}>FLIGHT</th>
              <th className={th}>ROUTE</th>
              <th className={th}>PAX</th>
              <th className={th}>STATUS</th>
            </tr>
          </thead>
          <tbody className="font-mono text-[13px]">
            {deps.map(({ b, name, pax }) => {
              const w = when(b.departAt, routeTimeZone(b.route));
              const seg = b.segments?.[0];
              const s = depStatus(b);
              return (
                <tr
                  key={b.id}
                  className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.03]"
                >
                  <td className={td}>
                    <Link href={`/admin/tiket/${b.id}`} className="block">
                      <span className="text-base font-bold text-amber-300">
                        {w.time}
                      </span>
                      <span className="block text-[10px] text-white/40">
                        {w.date}
                      </span>
                    </Link>
                  </td>
                  <td className={td}>
                    <span className="font-semibold">
                      {seg?.flightNo ??
                        (b.airline ?? "—").toUpperCase().slice(0, 10)}
                    </span>
                    <span className="block max-w-28 truncate font-sans text-[11px] text-white/45">
                      {name}
                    </span>
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    {seg
                      ? `${seg.from}→${b.segments!.at(-1)!.to}`
                      : b.route.replace("-", "→")}
                  </td>
                  <td className={td}>{pax || 1}</td>
                  <td className={td}>
                    <Status {...s} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Board>

      <Board
        title="ARRIVALS · CAI"
        sub="Kedatangan VOA di Kairo · jam Kairo"
        icon="arr"
        empty={arrs.length === 0}
      >
        <table className="w-full">
          <thead>
            <tr className="border-b border-white/[0.06]">
              <th className={th}>TIME</th>
              <th className={th}>FLIGHT</th>
              <th className={th}>ORDER</th>
              <th className={th}>PAX</th>
              <th className={th}>STATUS</th>
            </tr>
          </thead>
          <tbody className="font-mono text-[13px]">
            {arrs.map(({ v, name }) => {
              const w = when(v.arrivalAt, TZ_CAIRO);
              const s = arrStatus(v);
              return (
                <tr
                  key={v.id}
                  className="border-b border-white/[0.04] last:border-0 hover:bg-white/[0.03]"
                >
                  <td className={td}>
                    <Link href={`/admin/voa/${v.id}`} className="block">
                      <span className="text-base font-bold text-amber-300">
                        {w.time}
                      </span>
                      <span className="block text-[10px] text-white/40">
                        {w.date}
                      </span>
                    </Link>
                  </td>
                  <td className={td}>
                    <span className="font-semibold">{v.flightNo ?? "—"}</span>
                    <span className="block max-w-28 truncate font-sans text-[11px] text-white/45">
                      {name}
                    </span>
                  </td>
                  <td className={`${td} text-[11px] text-white/60`}>
                    {v.code}
                  </td>
                  <td className={td}>{v.pax}</td>
                  <td className={td}>
                    <Status {...s} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Board>
    </div>
  );
}
