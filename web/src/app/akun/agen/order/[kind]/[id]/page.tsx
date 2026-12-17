import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { postAgentUpdate } from "@/app/tracking-actions";
import { OrderTimeline } from "@/components/order-timeline";
import { PublicFlash } from "@/components/public-flash";
import { TrackingForm } from "@/components/tracking-form";
import { Panel, SectionHeading } from "@/components/public-shell";
import { getDb, schema } from "@/db";
import { idParam } from "@/lib/form";
import { requireMember } from "@/lib/member";
import { bookingStatusMeta, studentVisaStatusMeta, voaMeta } from "@/lib/status";
import { orderBalance } from "@/lib/payments";
import { getSettings } from "@/lib/settings";
import { fmtDate, fmtDateTime, routeTimeZone, TZ_CAIRO } from "@/lib/time";
import { agentStepsFor, canAgentTrack, orderProgress, orderUpdates } from "@/lib/tracking";
import { ProgressSteps } from "@/components/agent-progress";

export const metadata = { title: "Tracking order" };

/** One order of the agent's customer: status, timeline and the form to post an update. */
export default async function AgentOrderPage({
  params,
  searchParams,
}: PageProps<"/akun/agen/order/[kind]/[id]">) {
  const me = await requireMember();
  if (me.agentStatus !== "aktif") redirect("/akun/agen");
  const { kind, id: rawId } = await params;
  if (kind !== "tiket" && kind !== "voa" && kind !== "student") notFound();
  const id = idParam(rawId);
  const sp = await searchParams;
  const db = await getDb();

  const order =
    kind === "tiket"
      ? await db.query.bookings.findFirst({ where: eq(schema.bookings.id, id) })
      : kind === "student"
        ? await db.query.studentVisas.findFirst({ where: eq(schema.studentVisas.id, id) })
        : await db.query.voaOrders.findFirst({
            where: eq(schema.voaOrders.id, id),
          });
  if (!order) notFound();
  const customer = await db.query.customers.findFirst({
    where: eq(schema.customers.id, order.customerId),
  });
  // Same answer for "not found" and "not yours", so codes of other agents' orders don't leak.
  if (!customer || !canAgentTrack(me, customer)) notFound();

  const updates = await orderUpdates(kind, id);
  const steps = agentStepsFor(kind, order.status);
  const progress = orderProgress(kind, order.status);
  const cancelled = order.status === "batal";
  // Whether the customer has paid, without prices: the agent follows progress, not money.
  const bal = await orderBalance(
    kind === "tiket" ? { bookingId: id } : kind === "student" ? { studentVisaId: id } : { voaId: id },
    await getSettings(),
  );
  const payment =
    order.status === "batal"
      ? "Dibatalkan"
      : bal.total == null
        ? "Harga belum dikirim"
        : bal.due === 0
          ? "Lunas"
          : bal.paid > 0
            ? "Sebagian sudah dibayar"
            : "Belum dibayar";
  const student =
    "passengerId" in order
      ? await db.query.passengers.findFirst({ where: eq(schema.passengers.id, order.passengerId), columns: { fullName: true } })
      : null;

  const facts: { l: string; v: string }[] =
    "passengerId" in order
      ? [
          { l: "Status", v: studentVisaStatusMeta[order.status].label },
          { l: "Mahasiswa", v: student?.fullName ?? "-" },
          { l: "Berkas masuk", v: order.submittedAt ? fmtDate(order.submittedAt) : "Belum" },
          { l: "Pembayaran", v: payment },
        ]
      : "route" in order
      ? [
          { l: "Status", v: bookingStatusMeta[order.status].label },
          { l: "Rute", v: order.route.replace("-", " → ") },
          { l: "Maskapai", v: order.airline ?? "-" },
          {
            l: "Berangkat",
            v: fmtDateTime(order.departAt, routeTimeZone(order.route)),
          },
          { l: "Pembayaran", v: payment },
        ]
      : [
          { l: "Status", v: voaMeta(order).label },
          { l: "Jumlah", v: `${order.pax} orang` },
          {
            l: "Penerbangan",
            v:
              [order.airline, order.flightNo].filter(Boolean).join(" · ") ||
              "-",
          },
          { l: "Tiba di Kairo", v: fmtDateTime(order.arrivalAt, TZ_CAIRO) },
          { l: "Pembayaran", v: payment },
        ];

  return (
    <div className="space-y-3 sm:space-y-6">
      <Link
        href="/akun/agen/order"
        className="text-sm text-ink/75 hover:text-ink"
      >
        ← Semua order customer
      </Link>
      <PublicFlash sp={sp} />
      <div>
        <p className="text-sm font-medium text-ink/60">
          {kind === "tiket" ? "Tiket pesawat" : kind === "student" ? "Visa Student" : "Visa on Arrival Mesir"}
        </p>
        <h1 className="text-xl font-bold sm:mt-1 tracking-[-0.022em] sm:text-3xl">
          {order.code} · {customer.name}
        </h1>
      </div>

      <section className="rounded-2xl bg-brand-50 p-4 sm:p-6">
        {cancelled ? (
          <p className="font-semibold text-brand-900">Order ini dibatalkan.</p>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-sm font-semibold">Perjalanan order</h2>
              <span className="text-sm font-bold tabular-nums text-brand-900">
                {Math.round((progress.index / (progress.steps.length - 1)) * 100)}%
              </span>
            </div>
            <div className="mt-3">
              <ProgressSteps progress={progress} />
            </div>
          </>
        )}
      </section>

      <Panel>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm sm:gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {facts.map((f) => (
            <div key={f.l}>
              <dt className="text-xs text-ink/65">{f.l}</dt>
              <dd className="mt-0.5 font-medium">{f.v}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <section>
        <SectionHeading>Kirim kabar</SectionHeading>
        <Panel>
          <TrackingForm
            action={postAgentUpdate.bind(null, kind, id)}
            steps={steps}
          />
          <p className="mt-3 text-xs text-ink/60">
            Kabar tampil ke customer di halaman Lacak (tanpa foto) dan di
            akunnya (dengan foto). Temantiket juga melihatnya.
          </p>
        </Panel>
      </section>

      <section>
        <SectionHeading>Timeline</SectionHeading>
        <Panel>
          <OrderTimeline updates={updates} />
        </Panel>
      </section>
    </div>
  );
}
