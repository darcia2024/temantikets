import Link from "next/link";
import { desc, eq, ilike, like, or } from "drizzle-orm";
import { Badge, Card, Empty, PageHeader, SectionTitle } from "@/components/ui";
import { getDb, schema } from "@/db";
import { fmtMoney } from "@/lib/money";
import { displayWa } from "@/lib/phone";
import {
  bookingStatusMeta,
  studentVisaStatusMeta,
  voaStatusMeta,
} from "@/lib/status";
import { fmtDepart } from "@/lib/time";

export const metadata = { title: "Pencarian" };

export default async function SearchPage({
  searchParams,
}: PageProps<"/admin/cari">) {
  const sp = await searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 60);
  const db = await getDb();
  const text = `%${q.replace(/[%_]/g, "")}%`;
  const digits = q.replace(/\D/g, "").replace(/^0/, "");

  const [customers, bookings, voas, students] = q
    ? await Promise.all([
        db
          .select()
          .from(schema.customers)
          .where(
            or(
              ilike(schema.customers.name, text),
              digits.length >= 4
                ? like(schema.customers.wa, `%${digits}%`)
                : undefined,
            ),
          )
          .orderBy(desc(schema.customers.createdAt))
          .limit(20),
        db
          .select({ b: schema.bookings, name: schema.customers.name })
          .from(schema.bookings)
          .innerJoin(
            schema.customers,
            eq(schema.customers.id, schema.bookings.customerId),
          )
          .where(
            or(
              ilike(schema.bookings.code, text),
              ilike(schema.bookings.pnr, text),
              ilike(schema.customers.name, text),
            ),
          )
          .orderBy(desc(schema.bookings.createdAt))
          .limit(20),
        db
          .select({ v: schema.voaOrders, name: schema.customers.name })
          .from(schema.voaOrders)
          .innerJoin(
            schema.customers,
            eq(schema.customers.id, schema.voaOrders.customerId),
          )
          .where(
            or(
              ilike(schema.voaOrders.code, text),
              ilike(schema.voaOrders.flightNo, text),
              ilike(schema.customers.name, text),
            ),
          )
          .orderBy(desc(schema.voaOrders.createdAt))
          .limit(20),
        db
          .select({
            s: schema.studentVisas,
            name: schema.customers.name,
            student: schema.passengers.fullName,
          })
          .from(schema.studentVisas)
          .innerJoin(
            schema.customers,
            eq(schema.customers.id, schema.studentVisas.customerId),
          )
          .innerJoin(
            schema.passengers,
            eq(schema.passengers.id, schema.studentVisas.passengerId),
          )
          .where(
            or(
              ilike(schema.studentVisas.code, text),
              ilike(schema.studentVisas.trackingNo, text),
              ilike(schema.passengers.fullName, text),
              ilike(schema.customers.name, text),
            ),
          )
          .orderBy(desc(schema.studentVisas.createdAt))
          .limit(20),
      ])
    : [[], [], [], []];
  const total =
    customers.length + bookings.length + voas.length + students.length;

  return (
    <>
      <PageHeader
        title={q ? `Hasil untuk "${q}"` : "Pencarian"}
        note={q && total > 0 ? `${total} yang cocok.` : undefined}
      />
      <form className="mb-4 lg:hidden">
        <input
          name="q"
          defaultValue={q}
          placeholder="Cari customer, WA, kode order, PNR…"
          className="block w-full rounded-xl bg-white px-4 py-3 ring-1 ring-ink/30 focus:outline-none focus:ring-2 focus:ring-brand-500"
        />
      </form>
      {!q ? (
        <Empty>
          Ketik nama customer, nomor WA, kode order (TIKET-…, VOA-…, STUDENT-…), PNR, atau nomor
          resi.
        </Empty>
      ) : total === 0 ? (
        <Empty>Tidak ada yang cocok.</Empty>
      ) : (
        <div className="[&>h2:first-child]:mt-0">
          {customers.length > 0 && (
            <>
              <SectionTitle>Customer ({customers.length})</SectionTitle>
              <Card className="divide-y divide-ink/5 p-0">
                {customers.map((c) => (
                  <Link
                    key={c.id}
                    href={`/admin/customer/${c.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 hover:text-brand-700"
                  >
                    <span className="font-medium">{c.name}</span>
                    <span className="text-ink/65">{displayWa(c.wa)}</span>
                  </Link>
                ))}
              </Card>
            </>
          )}
          {bookings.length > 0 && (
            <>
              <SectionTitle>Tiket ({bookings.length})</SectionTitle>
              <Card className="divide-y divide-ink/5 p-0">
                {bookings.map(({ b, name }) => (
                  <Link
                    key={b.id}
                    href={`/admin/tiket/${b.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 hover:text-brand-700"
                  >
                    <span className="min-w-0">
                      <span className="text-xs tabular-nums text-ink/65">
                        {b.code}
                      </span>
                      <span className="block truncate font-medium">
                        {name} · {b.route} · {fmtDepart(b)}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="hidden text-ink/75 sm:inline">
                        {fmtMoney(b.sellPrice, b.currency)}
                      </span>
                      <Badge tone={bookingStatusMeta[b.status].tone}>
                        {bookingStatusMeta[b.status].label}
                      </Badge>
                    </span>
                  </Link>
                ))}
              </Card>
            </>
          )}
          {voas.length > 0 && (
            <>
              <SectionTitle>VOA ({voas.length})</SectionTitle>
              <Card className="divide-y divide-ink/5 p-0">
                {voas.map(({ v, name }) => (
                  <Link
                    key={v.id}
                    href={`/admin/voa/${v.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 hover:text-brand-700"
                  >
                    <span className="min-w-0">
                      <span className="text-xs tabular-nums text-ink/65">
                        {v.code}
                      </span>
                      <span className="block truncate font-medium">
                        {name} · {v.pax} orang
                      </span>
                    </span>
                    <Badge tone={voaStatusMeta[v.status].tone}>
                      {voaStatusMeta[v.status].label}
                    </Badge>
                  </Link>
                ))}
              </Card>
            </>
          )}
          {students.length > 0 && (
            <>
              <SectionTitle>Visa student ({students.length})</SectionTitle>
              <Card className="divide-y divide-ink/5 p-0">
                {students.map(({ s, name, student }) => (
                  <Link
                    key={s.id}
                    href={`/admin/visa-student/${s.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3 hover:text-brand-700"
                  >
                    <span className="min-w-0">
                      <span className="text-xs tabular-nums text-ink/65">
                        {s.code}
                      </span>
                      <span className="block truncate font-medium">
                        {student}, dipesan {name}
                      </span>
                    </span>
                    <Badge tone={studentVisaStatusMeta[s.status].tone}>
                      {studentVisaStatusMeta[s.status].label}
                    </Badge>
                  </Link>
                ))}
              </Card>
            </>
          )}
        </div>
      )}
    </>
  );
}
