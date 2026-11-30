import Image from "next/image";
import Link from "next/link";
import { and, asc, eq, gte, inArray, isNull, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Logo } from "@/components/logo";
import { PushToggle } from "@/components/push-toggle";
import { DashboardPanels } from "./dashboard-panels";
import { Badge, Card, SectionTitle } from "@/components/ui";
import { fmtMoney } from "@/lib/money";
import { voaStatusMeta } from "@/lib/status";
import { supplierBalances } from "@/lib/suppliers";
import {
  addBusinessDays,
  fmtCountdown,
  fmtDateTime,
  fmtDepart,
  TZ_CAIRO,
} from "@/lib/time";

export const metadata = { title: "Hari ini" };

function Item({
  href,
  title,
  sub,
  right,
  danger,
}: {
  href: string;
  title: string;
  sub: string;
  right?: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`flex items-center justify-between gap-3 px-4 py-3 hover:bg-gray-50 ${danger ? "bg-red-50" : ""}`}
    >
      <div className="min-w-0">
        <p className="truncate font-medium">{title}</p>
        <p className="truncate text-sm text-gray-500">{sub}</p>
      </div>
      {right}
    </Link>
  );
}

export default async function TodayPage() {
  const db = await getDb();
  const now = new Date();
  const in3d = new Date(now.getTime() + 3 * 86400000);

  const [holds, requests, voas, departures, cash] = await Promise.all([
    db
      .select({ b: schema.bookings, name: schema.customers.name })
      .from(schema.bookings)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.bookings.customerId),
      )
      .where(eq(schema.bookings.status, "hold"))
      .orderBy(asc(schema.bookings.timeLimitAt)),
    db
      .select()
      .from(schema.ticketRequests)
      .where(eq(schema.ticketRequests.status, "baru"))
      .orderBy(asc(schema.ticketRequests.createdAt)),
    db
      .select({ v: schema.voaOrders, name: schema.customers.name })
      .from(schema.voaOrders)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.voaOrders.customerId),
      )
      .where(
        inArray(schema.voaOrders.status, [
          "konfirmasi",
          "dokumen",
          "dp",
          "otb_terbit",
          "lunas",
        ]),
      )
      .orderBy(asc(schema.voaOrders.arrivalAt)),
    db
      .select({ b: schema.bookings, name: schema.customers.name })
      .from(schema.bookings)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.bookings.customerId),
      )
      .where(
        and(
          inArray(schema.bookings.status, ["issued", "dibayar"]),
          gte(schema.bookings.departAt, now),
          lte(schema.bookings.departAt, in3d),
        ),
      )
      .orderBy(asc(schema.bookings.departAt)),
    db
      .select()
      .from(schema.payments)
      .where(
        and(
          eq(schema.payments.method, "tunai"),
          isNull(schema.payments.depositedAt),
        ),
      ),
  ]);

  const [suppliers, balances, openChanges] = await Promise.all([
    db.select().from(schema.suppliers).where(eq(schema.suppliers.active, true)),
    supplierBalances(),
    db
      .select({
        c: schema.bookingChanges,
        code: schema.bookings.code,
        name: schema.customers.name,
      })
      .from(schema.bookingChanges)
      .innerJoin(
        schema.bookings,
        eq(schema.bookings.id, schema.bookingChanges.bookingId),
      )
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.bookings.customerId),
      )
      .where(inArray(schema.bookingChanges.status, ["diajukan", "diproses"]))
      .orderBy(asc(schema.bookingChanges.createdAt)),
  ]);
  const lowSuppliers = suppliers.filter(
    (s) => s.lowBalance != null && (balances.get(s.id) ?? 0) < s.lowBalance,
  );

  const proofs = await db
    .select({
      p: schema.paymentProofs,
      bookingCode: schema.bookings.code,
      voaCode: schema.voaOrders.code,
    })
    .from(schema.paymentProofs)
    .leftJoin(
      schema.bookings,
      eq(schema.bookings.id, schema.paymentProofs.bookingId),
    )
    .leftJoin(
      schema.voaOrders,
      eq(schema.voaOrders.id, schema.paymentProofs.voaId),
    )
    .where(eq(schema.paymentProofs.status, "menunggu"))
    .orderBy(asc(schema.paymentProofs.createdAt));

  const paidNotIssued = await db
    .select({ b: schema.bookings, name: schema.customers.name })
    .from(schema.bookings)
    .innerJoin(
      schema.customers,
      eq(schema.customers.id, schema.bookings.customerId),
    )
    .where(eq(schema.bookings.status, "dibayar"));

  const voaAction: Record<string, string> = {
    konfirmasi: "Minta paspor + tiket PP",
    dokumen: "Tagih DP 50%",
    dp: "Proses OK to Board",
    otb_terbit: "Kirim OTB + tagih pelunasan",
    lunas: "Siapkan Mandub",
  };
  const cashCount = cash.length;
  const nothing =
    holds.length +
      requests.length +
      voas.length +
      departures.length +
      paidNotIssued.length +
      openChanges.length +
      lowSuppliers.length +
      proofs.length ===
    0;

  return (
    <>
      <header className="relative isolate -mx-2 -mt-3 mb-5 overflow-hidden rounded-[28px] lg:hidden bg-[linear-gradient(180deg,#0b2240_0%,#0b3f66_55%,#2a83b4_100%)] px-5 pb-7 pt-5 text-white">
        <Image
          src="/photos/all-gizah-pyramids.jpg"
          alt=""
          fill
          sizes="672px"
          className="-z-10 object-cover object-[60%_35%] opacity-[0.12] mix-blend-luminosity"
        />
        <div className="flex items-center justify-between">
          <span className="hidden">
            <Logo tone="white" size={28} />
          </span>
          <Link
            href="/admin/pantau"
            className="rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium ring-1 ring-white/25 backdrop-blur hover:bg-white/20"
          >
            Pantau
          </Link>
        </div>
        <p className="mt-5 text-sm text-white/80">
          {new Intl.DateTimeFormat("id-ID", {
            timeZone: "Asia/Jakarta",
            weekday: "long",
            day: "numeric",
            month: "long",
          }).format(now)}
        </p>
        <h1 className="text-3xl font-semibold leading-tight tracking-tight">
          Hari ini
        </h1>
      </header>
      {/* Desktop: compact ERP heading + overview panels */}
      <div className="mb-5 hidden items-end justify-between lg:flex">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-ink/50">
            Ringkasan bisnis bulan ini dan yang perlu ditindak hari ini.
          </p>
        </div>
        <PushToggle vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
      </div>
      <DashboardPanels />
      <h2 className="mb-3 hidden text-xs font-medium uppercase tracking-[0.15em] text-ink/45 lg:block">
        Perlu tindakan hari ini
      </h2>

      {/* At-a-glance numbers; each opens the place to act on it. */}
      <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6">
        {[
          {
            l: "HOLD aktif",
            v: holds.length,
            href: "/admin/tiket",
            warn: holds.some(
              (h) =>
                h.b.timeLimitAt &&
                h.b.timeLimitAt.getTime() - now.getTime() < 6 * 3600000,
            ),
          },
          {
            l: "Bukti transfer",
            v: proofs.length,
            href: "#bukti",
            warn: proofs.length > 0,
          },
          {
            l: "Request baru",
            v: requests.length,
            href: "/admin/request",
            warn: requests.length > 0,
          },
          {
            l: "VOA perlu aksi",
            v: voas.length,
            href: "/admin/voa",
            warn: false,
          },
          {
            l: "Berangkat 3 hari",
            v: departures.length,
            href: "/admin/tiket",
            warn: false,
          },
          {
            l: "Tunai belum setor",
            v: cashCount,
            href: "/admin/kas",
            warn: cashCount > 0,
          },
        ].map((s) => (
          <Link
            key={s.l}
            href={s.href}
            className={`rounded-2xl p-3 ring-1 transition hover:-translate-y-0.5 hover:shadow-md sm:p-4 ${
              s.warn && s.v > 0
                ? "bg-amber-50 ring-amber-200"
                : "bg-white ring-ink/5"
            }`}
          >
            <p className="text-[11px] leading-tight text-ink/55 sm:text-xs">
              {s.l}
            </p>
            <p
              className={`mt-1 text-2xl font-semibold tracking-tight ${s.warn && s.v > 0 ? "text-amber-800" : ""}`}
            >
              {s.v}
            </p>
          </Link>
        ))}
      </div>
      <div className="mb-2 flex gap-2 overflow-x-auto [scrollbar-width:none]">
        {[
          { href: "/admin/tiket/baru", l: "+ Booking tiket" },
          { href: "/admin/voa/baru", l: "+ Order VOA" },
          { href: "/admin/customer/baru", l: "+ Customer" },
          { href: "/admin/pantau", l: "Pantau" },
        ].map((a, i) => (
          <Link
            key={a.href}
            href={a.href}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium transition ${
              i === 0
                ? "bg-ink text-white hover:bg-brand-800"
                : "bg-white ring-1 ring-ink/10 hover:bg-ink/[0.03]"
            }`}
          >
            {a.l}
          </Link>
        ))}
      </div>
      <div className="lg:hidden">
        <PushToggle vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
      </div>

      {nothing && (
        <Card className="mt-4 text-center text-sm text-gray-500">
          Tidak ada yang mendesak. Alhamdulillah.
        </Card>
      )}

      <div className="lg:columns-2 lg:gap-x-6">
        {holds.length > 0 && (
          <section className="break-inside-avoid">
            <SectionTitle>Time limit HOLD ({holds.length})</SectionTitle>
            <Card className="divide-y divide-gray-100 overflow-hidden p-0">
              {holds.map(({ b, name }) => {
                const left = b.timeLimitAt
                  ? b.timeLimitAt.getTime() - now.getTime()
                  : Infinity;
                return (
                  <Item
                    key={b.id}
                    href={`/admin/tiket/${b.id}`}
                    title={name}
                    sub={`${b.route} · ${b.airline ?? "-"} · ${fmtMoney(b.sellPrice, b.currency)}`}
                    danger={left < 2 * 3600000}
                    right={
                      <span
                        className={`shrink-0 text-right text-sm font-semibold ${left < 6 * 3600000 ? "text-red-700" : "text-amber-800"}`}
                      >
                        {fmtCountdown(b.timeLimitAt, now)}
                      </span>
                    }
                  />
                );
              })}
            </Card>
          </section>
        )}

        {proofs.length > 0 && (
          <section id="bukti" className="scroll-mt-4 break-inside-avoid">
            <SectionTitle>
              Bukti transfer perlu dicek ({proofs.length})
            </SectionTitle>
            <Card className="divide-y divide-gray-100 overflow-hidden p-0">
              {proofs.map(({ p, bookingCode, voaCode }) => (
                <Item
                  key={p.id}
                  href={
                    p.bookingId
                      ? `/admin/tiket/${p.bookingId}`
                      : `/admin/voa/${p.voaId}`
                  }
                  title={`${bookingCode ?? voaCode} · ${fmtMoney(p.amount, p.currency)}`}
                  sub={`${p.payerName ?? "Tanpa nama"} · ${fmtDateTime(p.createdAt)}`}
                  right={<Badge tone="amber">Cek</Badge>}
                />
              ))}
            </Card>
          </section>
        )}

        {paidNotIssued.length > 0 && (
          <section className="break-inside-avoid">
            <SectionTitle>
              Sudah bayar, belum issued ({paidNotIssued.length})
            </SectionTitle>
            <Card className="divide-y divide-gray-100 overflow-hidden p-0">
              {paidNotIssued.map(({ b, name }) => (
                <Item
                  key={b.id}
                  href={`/admin/tiket/${b.id}`}
                  title={name}
                  sub={`${b.code} · ${b.route} · ${b.airline ?? "-"}`}
                  right={<Badge tone="blue">Issue</Badge>}
                />
              ))}
            </Card>
          </section>
        )}

        {lowSuppliers.length > 0 && (
          <section className="break-inside-avoid">
            <SectionTitle>Deposit supplier menipis</SectionTitle>
            <Card className="divide-y divide-gray-100 overflow-hidden p-0">
              {lowSuppliers.map((s) => (
                <Item
                  key={s.id}
                  href={`/admin/supplier/${s.id}`}
                  title={s.name}
                  sub={`Batas ${fmtMoney(s.lowBalance, s.currency)}`}
                  danger
                  right={
                    <span className="shrink-0 text-sm font-semibold text-red-700">
                      {fmtMoney(balances.get(s.id) ?? 0, s.currency)}
                    </span>
                  }
                />
              ))}
            </Card>
          </section>
        )}

        {openChanges.length > 0 && (
          <section className="break-inside-avoid">
            <SectionTitle>
              Reschedule / refund berjalan ({openChanges.length})
            </SectionTitle>
            <Card className="divide-y divide-gray-100 overflow-hidden p-0">
              {openChanges.map(({ c, code, name }) => (
                <Item
                  key={c.id}
                  href={`/admin/tiket/${c.bookingId}`}
                  title={name}
                  sub={`${code} · ${c.kind}${c.reason ? ` · ${c.reason}` : ""}`}
                  right={
                    <Badge tone={c.status === "diajukan" ? "amber" : "blue"}>
                      {c.status}
                    </Badge>
                  }
                />
              ))}
            </Card>
          </section>
        )}

        {requests.length > 0 && (
          <section className="break-inside-avoid">
            <SectionTitle>
              Request baru dari website ({requests.length})
            </SectionTitle>
            <Card className="divide-y divide-gray-100 overflow-hidden p-0">
              {requests.map((r) => (
                <Item
                  key={r.id}
                  href="/admin/request"
                  title={r.name}
                  sub={`${r.route} · ${r.pax} orang · ${r.code}`}
                  right={<Badge tone="amber">Baru</Badge>}
                />
              ))}
            </Card>
          </section>
        )}

        {voas.length > 0 && (
          <section className="break-inside-avoid">
            <SectionTitle>VOA perlu tindakan ({voas.length})</SectionTitle>
            <Card className="divide-y divide-gray-100 overflow-hidden p-0">
              {voas.map(({ v, name }) => {
                const tight =
                  v.arrivalAt &&
                  ((v.status === "dp" &&
                    v.dpAt &&
                    v.arrivalAt < addBusinessDays(v.dpAt, 4)) ||
                    (["konfirmasi", "dokumen"].includes(v.status) &&
                      v.arrivalAt < addBusinessDays(now, 4)));
                return (
                  <Item
                    key={v.id}
                    href={`/admin/voa/${v.id}`}
                    title={name}
                    sub={`${voaAction[v.status]} · tiba ${fmtDateTime(v.arrivalAt, TZ_CAIRO)}`}
                    danger={!!tight}
                    right={
                      <Badge tone={voaStatusMeta[v.status].tone}>
                        {voaStatusMeta[v.status].label}
                      </Badge>
                    }
                  />
                );
              })}
            </Card>
          </section>
        )}

        {departures.length > 0 && (
          <section className="break-inside-avoid">
            <SectionTitle>
              Berangkat 3 hari ke depan ({departures.length})
            </SectionTitle>
            <Card className="divide-y divide-gray-100 overflow-hidden p-0">
              {departures.map(({ b, name }) => (
                <Item
                  key={b.id}
                  href={`/admin/tiket/${b.id}`}
                  title={name}
                  sub={`${b.route} · ${fmtDepart(b)}`}
                  right={<Badge tone="violet">Reminder</Badge>}
                />
              ))}
            </Card>
          </section>
        )}
      </div>

      {cashCount > 0 && (
        <Link
          href="/admin/kas"
          className="mt-6 block rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200"
        >
          {cashCount} penerimaan tunai belum ditandai disetor →
        </Link>
      )}
    </>
  );
}
