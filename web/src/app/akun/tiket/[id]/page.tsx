import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { PrintButton } from "@/components/print-button";
import { Icon } from "@/components/public-shell";
import { Badge, Card, SectionTitle } from "@/components/ui";
import { getDb, schema } from "@/db";
import type { FlightSegment } from "@/db/schema";
import {
  AIRPORTS,
  airportCity,
  fmtDuration,
  fmtLocal,
  segmentInstant,
} from "@/lib/itinerary";
import { requireMember } from "@/lib/member";
import { bookingStatusMeta } from "@/lib/status";
import { fmtDepart } from "@/lib/time";

export const metadata = { title: "Itinerary" };

/** Split flights into journeys: a gap of more than 24 hours means the return trip. */
function journeys(segs: FlightSegment[]): FlightSegment[][] {
  const out: FlightSegment[][] = [];
  segs.forEach((s, i) => {
    const prev = segs[i - 1];
    const gap = prev
      ? (segmentInstant(s.from, s.depart)?.getTime() ?? 0) -
        (segmentInstant(prev.to, prev.arrive)?.getTime() ?? 0)
      : 0;
    if (!prev || gap > 24 * 3600000) out.push([s]);
    else out[out.length - 1].push(s);
  });
  return out;
}

function Leg({ s, airline }: { s: FlightSegment; airline: string | null }) {
  const dep = fmtLocal(s.depart);
  const arr = fmtLocal(s.arrive);
  const dur = fmtDuration(
    segmentInstant(s.from, s.depart),
    segmentInstant(s.to, s.arrive),
  );
  const nextDay = s.arrive.slice(0, 10) !== s.depart.slice(0, 10);
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-ink/5 sm:p-5">
      <div className="flex items-center justify-between gap-2 text-xs text-ink/50">
        <span className="font-medium text-ink/70">
          {s.airline || airline || "Penerbangan"} · {s.flightNo}
        </span>
        <span>{dep.date}</span>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <div>
          <p className="text-2xl font-semibold tracking-tight">{dep.time}</p>
          <p className="text-sm font-semibold">{s.from}</p>
          <p className="truncate text-xs text-ink/50">
            {AIRPORTS[s.from]?.city ?? ""}
          </p>
        </div>
        <div className="flex min-w-20 flex-col items-center text-ink/35">
          <span className="text-[11px] text-ink/50">{dur ?? ""}</span>
          <div className="flex w-full items-center gap-1">
            <span className="h-px flex-1 bg-current" />
            <span className="rotate-90 text-brand-600">
              <Icon name="plane" size={16} />
            </span>
            <span className="h-px flex-1 bg-current" />
          </div>
          <span className="text-[11px]">langsung</span>
        </div>
        <div className="text-right">
          <p className="text-2xl font-semibold tracking-tight">
            {arr.time}
            {nextDay && (
              <sup className="ml-0.5 text-xs font-medium text-amber-700">
                +1
              </sup>
            )}
          </p>
          <p className="text-sm font-semibold">{s.to}</p>
          <p className="truncate text-xs text-ink/50">
            {AIRPORTS[s.to]?.city ?? ""}
          </p>
        </div>
      </div>
      {nextDay && (
        <p className="mt-2 text-right text-[11px] text-amber-700">
          Tiba {arr.date}
        </p>
      )}
    </div>
  );
}

export default async function ItineraryPage({
  params,
}: PageProps<"/akun/tiket/[id]">) {
  const me = await requireMember();
  const { id } = await params;
  const db = await getDb();
  const b = await db.query.bookings.findFirst({
    where: and(
      eq(schema.bookings.id, Number(id) || 0),
      eq(schema.bookings.customerId, me.id),
    ),
  });
  if (!b || b.status === "penawaran") notFound();

  const [pax, files] = await Promise.all([
    db
      .select({ fullName: schema.passengers.fullName })
      .from(schema.bookingPassengers)
      .innerJoin(
        schema.passengers,
        eq(schema.passengers.id, schema.bookingPassengers.passengerId),
      )
      .where(eq(schema.bookingPassengers.bookingId, b.id))
      .orderBy(asc(schema.passengers.id)),
    db
      .select({
        filename: schema.files.filename,
        shareToken: schema.files.shareToken,
      })
      .from(schema.files)
      .where(
        and(eq(schema.files.bookingId, b.id), eq(schema.files.kind, "tiket")),
      ),
  ]);
  const tickets = (b.ticketNumbers ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const segs = b.segments ?? [];
  const trips = journeys(segs);
  const first = segs[0];
  const outbound = trips[0] ?? [];
  const from = first?.from ?? b.route.split("-")[0];
  const to = outbound.at(-1)?.to ?? b.route.split("-")[1];
  const meta = bookingStatusMeta[b.status];

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-2 print:hidden">
        <Link href="/akun" className="text-sm text-ink/60 hover:text-ink">
          ← Kembali ke order
        </Link>
        <PrintButton />
      </div>

      {/* Ticket header, boarding-pass style */}
      <div className="overflow-hidden rounded-3xl bg-white ring-1 ring-ink/5">
        <div className="bg-[linear-gradient(140deg,#0b2240_0%,#0b3f66_60%,#2a83b4_100%)] p-5 text-white sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-white/60">
                {b.airline ?? "Tiket pesawat"}
              </p>
              <p className="font-mono text-sm text-white/80">{b.code}</p>
            </div>
            <Badge tone={meta.tone}>{meta.label}</Badge>
          </div>
          <div className="mt-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-4xl font-semibold tracking-tight">{from}</p>
              <p className="text-sm text-white/70">{airportCity(from)}</p>
            </div>
            <div className="flex flex-1 items-center gap-2 text-white/40">
              <span className="h-px flex-1 border-t border-dashed border-white/40" />
              <span className="rotate-90 text-white">
                <Icon name="plane" size={20} />
              </span>
              <span className="h-px flex-1 border-t border-dashed border-white/40" />
            </div>
            <div className="text-right">
              <p className="text-4xl font-semibold tracking-tight">{to}</p>
              <p className="text-sm text-white/70">{airportCity(to)}</p>
            </div>
          </div>
          <p className="mt-3 text-center text-xs text-white/70">
            {b.tripType === "return" ? "Pulang-pergi" : "Sekali jalan"}
            {outbound.length > 1
              ? ` · ${outbound.length - 1}x transit`
              : outbound.length === 1
                ? " · langsung"
                : ""}
          </p>
        </div>
        {/* Perforation */}
        <div className="relative h-0 border-t-2 border-dashed border-ink/10">
          <span className="absolute -left-3 -top-3 h-6 w-6 rounded-full bg-[#f3f6f9]" />
          <span className="absolute -right-3 -top-3 h-6 w-6 rounded-full bg-[#f3f6f9]" />
        </div>
        <dl className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4 sm:p-6">
          {[
            { l: "Kode booking (PNR)", v: b.pnr ?? "-", mono: true },
            {
              l: "Berangkat",
              v: first
                ? `${fmtLocal(first.depart).date}, ${fmtLocal(first.depart).time}`
                : fmtDepart(b),
            },
            { l: "Penumpang", v: `${pax.length || 1} orang` },
            { l: "Bagasi", v: b.baggage ?? "Sesuai aturan maskapai" },
          ].map((d) => (
            <div key={d.l}>
              <dt className="text-xs text-ink/45">{d.l}</dt>
              <dd
                className={`mt-0.5 font-semibold ${d.mono ? "font-mono tracking-wider" : ""}`}
              >
                {d.v}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Flights */}
      {trips.length === 0 ? (
        <Card className="mt-4 text-sm text-ink/60">
          Rincian penerbangan (nomor penerbangan, transit, jam tiba) akan muncul
          di sini setelah dilengkapi Temantiket. Untuk sementara, cek e-ticket
          di bawah.
        </Card>
      ) : (
        trips.map((trip, t) => {
          const total = fmtDuration(
            segmentInstant(trip[0].from, trip[0].depart),
            segmentInstant(trip.at(-1)!.to, trip.at(-1)!.arrive),
          );
          return (
            <section key={t} className="mt-6">
              <div className="mb-2.5 flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight">
                  {trips.length > 1
                    ? t === 0
                      ? "Berangkat"
                      : "Pulang"
                    : "Penerbangan"}{" "}
                  · {airportCity(trip[0].from)} → {airportCity(trip.at(-1)!.to)}
                </h2>
                {total && (
                  <span className="shrink-0 text-xs text-ink/50">
                    Total {total}
                  </span>
                )}
              </div>
              <div className="space-y-2">
                {trip.map((s, i) => {
                  const next = trip[i + 1];
                  const layover = next
                    ? fmtDuration(
                        segmentInstant(s.to, s.arrive),
                        segmentInstant(next.from, next.depart),
                      )
                    : null;
                  return (
                    <div key={i}>
                      <Leg s={s} airline={b.airline} />
                      {next && (
                        <div className="my-2 flex items-center gap-2 px-4 text-xs text-amber-800">
                          <span className="h-px flex-1 border-t border-dashed border-amber-300" />
                          <span className="rounded-full bg-amber-50 px-3 py-1 font-medium ring-1 ring-amber-200">
                            Transit di {airportCity(s.to)}
                            {layover ? ` · ${layover}` : ""}
                            {next.from !== s.to
                              ? ` · pindah ke ${next.from}`
                              : ""}
                          </span>
                          <span className="h-px flex-1 border-t border-dashed border-amber-300" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}

      {/* Passengers */}
      <SectionTitle>Penumpang</SectionTitle>
      <Card className="divide-y divide-ink/5 p-0">
        {(pax.length ? pax : [{ fullName: me.name }]).map((p, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-3 px-5 py-3 text-sm"
          >
            <div className="min-w-0">
              <p className="truncate font-medium uppercase">{p.fullName}</p>
              <p className="text-xs text-ink/50">Dewasa</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-ink/45">No. tiket</p>
              <p className="font-mono text-sm">{tickets[i] ?? "-"}</p>
            </div>
          </div>
        ))}
      </Card>

      {/* Documents and tips */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Card>
          <p className="flex items-center gap-2 font-semibold">
            <Icon name="doc" size={18} />
            E-ticket
          </p>
          {files.length === 0 ? (
            <p className="mt-2 text-sm text-ink/55">
              {["hold", "dibayar"].includes(b.status)
                ? "E-ticket PDF akan muncul di sini setelah tiket issued."
                : "File e-ticket belum diunggah di sini. Cek WhatsApp dari Temantiket, atau minta dikirim ulang."}
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {files.map((f) => (
                <li key={f.shareToken}>
                  <a
                    href={`/f/${f.shareToken}`}
                    target="_blank"
                    className="text-sm font-medium text-brand-700 underline"
                  >
                    {f.filename}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <p className="flex items-center gap-2 font-semibold">
            <Icon name="shield" size={18} />
            Sebelum berangkat
          </p>
          <ul className="mt-2 space-y-1 text-sm text-ink/60">
            <li>• Paspor berlaku minimal 6 bulan.</li>
            <li>• Datang ke bandara 3 jam sebelum berangkat.</li>
            <li>• Check-in online biasanya dibuka 24-48 jam sebelumnya.</li>
            <li>• Masuk Mesir dengan VOA? Bawa OK to Board.</li>
          </ul>
        </Card>
      </div>
      <p className="mt-4 text-center text-xs text-ink/40">
        Jam penerbangan dalam waktu lokal bandara masing-masing. Perubahan
        jadwal dari maskapai akan kami kabarkan lewat WhatsApp.
      </p>
    </>
  );
}
