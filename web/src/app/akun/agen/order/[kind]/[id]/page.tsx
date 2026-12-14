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
import { bookingStatusMeta, voaStatusMeta } from "@/lib/status";
import { fmtDateTime, routeTimeZone, TZ_CAIRO } from "@/lib/time";
import { agentStepsFor, canAgentTrack, orderUpdates } from "@/lib/tracking";

export const metadata = { title: "Tracking order" };

/** One order of the agent's customer: status, timeline and the form to post an update. */
export default async function AgentOrderPage({
  params,
  searchParams,
}: PageProps<"/akun/agen/order/[kind]/[id]">) {
  const me = await requireMember();
  if (me.agentStatus !== "aktif") redirect("/akun/agen");
  const { kind, id: rawId } = await params;
  if (kind !== "tiket" && kind !== "voa") notFound();
  const id = idParam(rawId);
  const sp = await searchParams;
  const db = await getDb();

  const order =
    kind === "tiket"
      ? await db.query.bookings.findFirst({ where: eq(schema.bookings.id, id) })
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

  const facts: { l: string; v: string }[] =
    "route" in order
      ? [
          { l: "Status", v: bookingStatusMeta[order.status].label },
          { l: "Rute", v: order.route.replace("-", " → ") },
          { l: "Maskapai", v: order.airline ?? "-" },
          {
            l: "Berangkat",
            v: fmtDateTime(order.departAt, routeTimeZone(order.route)),
          },
        ]
      : [
          { l: "Status", v: voaStatusMeta[order.status].label },
          { l: "Jumlah", v: `${order.pax} orang` },
          {
            l: "Penerbangan",
            v:
              [order.airline, order.flightNo].filter(Boolean).join(" · ") ||
              "-",
          },
          { l: "Tiba di Kairo", v: fmtDateTime(order.arrivalAt, TZ_CAIRO) },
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
          {kind === "tiket" ? "Tiket pesawat" : "Visa Munakhabat Mesir"}
        </p>
        <h1 className="text-xl font-bold sm:mt-1 tracking-[-0.022em] sm:text-3xl">
          {order.code} · {customer.name}
        </h1>
      </div>

      <Panel>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm sm:gap-4 sm:grid-cols-4">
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
