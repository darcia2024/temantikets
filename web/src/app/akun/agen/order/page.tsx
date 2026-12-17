import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq, max, ne, notInArray } from "drizzle-orm";
import { Panel, SectionHeading } from "@/components/public-shell";
import { Empty } from "@/components/ui";
import { getDb, schema } from "@/db";
import { fmtBoth, fmtCommission, orderCommissions, sumCommissions, type OrderCommission } from "@/lib/agents";
import { getSettings } from "@/lib/settings";
import { requireMember } from "@/lib/member";
import { bookingStatusMeta, studentVisaStatusMeta, voaMeta } from "@/lib/status";
import { fmtDate, fmtDateTime, TZ_CAIRO, routeTimeZone } from "@/lib/time";
import { agentStepsFor, orderProgress, PROGRESS_STAGES, type OrderProgress, type ProgressStage } from "@/lib/tracking";
import { PipelineChart, ProgressBar } from "@/components/agent-progress";

export const metadata = { title: "Tracking order customer" };

type Row = {
  kind: "tiket" | "voa" | "student";
  id: number;
  code: string;
  customer: string;
  status: string;
  statusLabel: string;
  when: string;
  lastUpdate: Date | null;
  canStep: boolean;
  progress: OrderProgress;
  commission?: OrderCommission;
};

const KIND_NAME = { tiket: "Tiket", voa: "VOA", student: "Visa Student" } as const;

function OrderList({ items }: { items: Row[] }) {
  return (
    <ul className="divide-y divide-ink/10">
      {items.map((r) => (
        <li key={`${r.kind}-${r.id}`}>
          <Link
            href={`/akun/agen/order/${r.kind}/${r.id}`}
            className="block py-4 hover:bg-ink/[0.02] sm:px-1"
          >
            <span className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block font-medium sm:truncate">
                {r.code}
                <span className="text-sm font-normal text-ink/60"> ({KIND_NAME[r.kind]})</span>
                <span className="hidden sm:inline"> · </span>
                <span className="block truncate text-sm sm:inline sm:text-base">
                  {r.customer}
                </span>
              </span>
              {r.commission && (
                <span className="block text-xs font-medium tabular-nums text-brand-900">
                  Komisi {fmtCommission(r.commission.amount, r.commission.currency)}{" "}
                  {r.commission.state === "masuk" ? "sudah masuk" : "menunggu"}
                </span>
              )}
              <span className="block text-xs text-ink/65">
                {r.when}
                {r.lastUpdate
                  ? ` · kabar terakhir ${fmtDate(r.lastUpdate)}`
                  : " · belum ada kabar"}
              </span>
            </span>
            <span className="flex shrink-0 flex-col-reverse items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
              {r.canStep && (
                <span className="text-xs text-ink/65">
                  bisa ditandai
                </span>
              )}
              <span className="text-sm font-semibold text-brand-700">
                {r.statusLabel}
              </span>
            </span>
            </span>
            <span className="mt-3 block">
              <ProgressBar progress={r.progress} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Every order of the agent's own customers, with the latest tracking update. */
export default async function AgentOrdersPage({ searchParams }: PageProps<"/akun/agen/order">) {
  const me = await requireMember();
  if (me.agentStatus !== "aktif") redirect("/akun/agen");
  const db = await getDb();
  // ?c=<id>: only that customer's orders (from the Customer tab). Must be one of mine.
  const cRaw = Number((await searchParams).c);
  const only = Number.isInteger(cRaw) && cRaw > 0
    ? await db.query.customers.findFirst({
        where: and(eq(schema.customers.id, cRaw), eq(schema.customers.referredById, me.id)),
        columns: { id: true, name: true },
      })
    : undefined;
  const whose = (col: typeof schema.customers.id) => (only ? eq(col, only.id) : undefined);

  const lastBooking = db
    .select({
      id: schema.orderUpdates.bookingId,
      at: max(schema.orderUpdates.createdAt).as("at"),
    })
    .from(schema.orderUpdates)
    .groupBy(schema.orderUpdates.bookingId)
    .as("lb");
  const lastVoa = db
    .select({
      id: schema.orderUpdates.voaId,
      at: max(schema.orderUpdates.createdAt).as("at"),
    })
    .from(schema.orderUpdates)
    .groupBy(schema.orderUpdates.voaId)
    .as("lv");
  const lastStudent = db
    .select({
      id: schema.orderUpdates.studentVisaId,
      at: max(schema.orderUpdates.createdAt).as("at"),
    })
    .from(schema.orderUpdates)
    .groupBy(schema.orderUpdates.studentVisaId)
    .as("ls");

  const [bookings, voas, students] = await Promise.all([
    db
      .select({
        b: schema.bookings,
        customer: schema.customers.name,
        last: lastBooking.at,
      })
      .from(schema.bookings)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.bookings.customerId),
      )
      .leftJoin(lastBooking, eq(lastBooking.id, schema.bookings.id))
      .where(
        and(
          eq(schema.customers.referredById, me.id),
          whose(schema.customers.id),
          // Offers are still being priced on WhatsApp; nothing to track yet.
          notInArray(schema.bookings.status, ["penawaran", "batal"]),
        ),
      )
      .orderBy(desc(schema.bookings.createdAt))
      .limit(100),
    db
      .select({
        v: schema.voaOrders,
        customer: schema.customers.name,
        last: lastVoa.at,
      })
      .from(schema.voaOrders)
      .innerJoin(
        schema.customers,
        eq(schema.customers.id, schema.voaOrders.customerId),
      )
      .leftJoin(lastVoa, eq(lastVoa.id, schema.voaOrders.id))
      .where(
        and(
          eq(schema.customers.referredById, me.id),
          whose(schema.customers.id),
          ne(schema.voaOrders.status, "batal"),
        ),
      )
      .orderBy(desc(schema.voaOrders.createdAt))
      .limit(100),
    db
      .select({
        s: schema.studentVisas,
        customer: schema.customers.name,
        last: lastStudent.at,
      })
      .from(schema.studentVisas)
      .innerJoin(schema.customers, eq(schema.customers.id, schema.studentVisas.customerId))
      .leftJoin(lastStudent, eq(lastStudent.id, schema.studentVisas.id))
      .where(
        and(
          eq(schema.customers.referredById, me.id),
          whose(schema.customers.id),
          ne(schema.studentVisas.status, "batal"),
        ),
      )
      .orderBy(desc(schema.studentVisas.createdAt))
      .limit(100),
  ]);

  const rows: Row[] = [
    ...bookings.map(({ b, customer, last }) => ({
      kind: "tiket" as const,
      id: b.id,
      code: b.code,
      customer,
      status: b.status,
      statusLabel: bookingStatusMeta[b.status].label,
      when: b.departAt
        ? `Berangkat ${fmtDateTime(b.departAt, routeTimeZone(b.route))}`
        : `${b.route}`,
      lastUpdate: last ? new Date(last) : null,
      canStep: agentStepsFor("tiket", b.status).length > 0,
      progress: orderProgress("tiket", b.status),
    })),
    ...voas.map(({ v, customer, last }) => ({
      kind: "voa" as const,
      id: v.id,
      code: v.code,
      customer,
      status: v.status,
      statusLabel: voaMeta(v).label,
      when: v.arrivalAt
        ? `Tiba ${fmtDateTime(v.arrivalAt, TZ_CAIRO)}`
        : `${v.pax} orang`,
      lastUpdate: last ? new Date(last) : null,
      canStep: agentStepsFor("voa", v.status).length > 0,
      progress: orderProgress("voa", v.status),
    })),
    ...students.map(({ s, customer, last }) => ({
      kind: "student" as const,
      id: s.id,
      code: s.code,
      customer,
      status: s.status,
      statusLabel: studentVisaStatusMeta[s.status].label,
      when: s.submittedAt ? `Berkas masuk ${fmtDate(s.submittedAt)}` : "Berkas belum masuk",
      lastUpdate: last ? new Date(last) : null,
      canStep: false,
      progress: orderProgress("student", s.status),
    })),
  ];
  const commissions = await orderCommissions(me.id, (await getSettings()).agent);
  for (const r of rows) r.commission = commissions.get(`${r.kind}:${r.id}`);
  const all = [...commissions.values()];
  const got = sumCommissions(all.filter((c) => c.state === "masuk"));
  const next = sumCommissions(all.filter((c) => c.state === "menunggu"));
  // Orders waiting for a step first, then the rest by newest code.
  const active = rows.filter((r) => !["selesai"].includes(r.status));
  const done = rows.filter((r) => r.status === "selesai");
  active.sort((a, b) => Number(b.canStep) - Number(a.canStep));
  const counts = Object.fromEntries(PROGRESS_STAGES.map((k) => [k, 0])) as Record<ProgressStage, number>;
  for (const r of rows) counts[r.progress.stage]++;
  const waitingKabar = active.filter((r) => !r.lastUpdate).length;
  const stats = [
    { l: "Berjalan", v: String(active.length) },
    { l: "Selesai", v: String(done.length) },
    { l: "Bisa kamu tandai", v: String(active.filter((r) => r.canStep).length) },
    { l: "Belum ada kabar", v: String(waitingKabar) },
  ];

  return (
    <div className="space-y-3 sm:space-y-6">
      <div>
        {only && (
          <Link href="/akun/agen?tab=customer" className="text-sm text-ink/75 hover:text-ink">
            ← Semua customer
          </Link>
        )}
        <h1 className="text-xl font-bold tracking-[-0.022em] sm:text-3xl">
          {only ? `Order ${only.name}` : "Tracking order customer"}
        </h1>
        <p className="mt-1 text-sm text-ink/70">
          Kirim kabar progres ke customer-mu, atau tandai langkah seperti
          dokumen diterima dan sudah berangkat. Status pembayaran, issued, dan
          OK to Board tetap diurus Temantiket.
        </p>
        {!only && (
          <p className="mt-2 text-sm font-semibold">
            Komisi dari order di bawah: {fmtBoth(got)} sudah masuk, {fmtBoth(next)} menunggu.
          </p>
        )}
      </div>
      {rows.length > 0 && (
        <section className="rounded-2xl bg-brand-50 p-4 sm:p-6">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.l}>
                <dt className="text-xs text-ink/65">{s.l}</dt>
                <dd className="text-2xl font-bold tabular-nums tracking-[-0.022em] text-brand-900 sm:text-3xl">{s.v}</dd>
              </div>
            ))}
          </dl>
          <h2 className="mt-5 mb-2.5 text-sm font-semibold sm:mt-6">Order ada di tahap mana</h2>
          <PipelineChart counts={counts} />
        </section>
      )}
      <section>
        <SectionHeading>Berjalan ({active.length})</SectionHeading>
        <Panel className="p-0">
          {active.length ? (
            <OrderList items={active} />
          ) : (
            <Empty>Belum ada order berjalan dari customer kamu.</Empty>
          )}
        </Panel>
      </section>
      {done.length > 0 && (
        <section>
          <SectionHeading>Selesai ({done.length})</SectionHeading>
          <Panel className="p-0">
            <OrderList items={done} />
          </Panel>
        </section>
      )}
    </div>
  );
}
