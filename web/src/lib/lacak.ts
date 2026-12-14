import { count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { BookingStatus } from "@/db/schema";
import { isGuessableCode, ORDER_CODE } from "./codes";
import { mandubStatusMeta, VOA_PUBLIC_STEPS, voaStatusMeta } from "./status";
import { orderUpdates, type OrderKind } from "./tracking";

export type LacakResult = {
  kind: "voa" | "tiket";
  code: string;
  /** Full name, or "Fitri L. J." when the code is guessable (see publicName). Never add phone or passport data here. */
  holder: string;
  pax: number;
  /** Passenger names, same rule as `holder`. */
  people: string[];
  status: string;
  statusLabel: string;
  cancelled: boolean;
  steps: { key: string; label: string; done: boolean; current: boolean }[];
  arrivalAt: string | null;
  /** VOA: which documents we already have. */
  docs: { passport: boolean; ticket: boolean } | null;
  /** VOA: when the deposit was paid (OK to Board is due 3-4 working days later). */
  dpAt: string | null;
  flightNo: string | null;
  /** Tickets only: route and departure time. */
  route: string | null;
  airline: string | null;
  departAt: string | null;
  mandub: string;
  updatedAt: string;
  /** Public tracking notes, newest first. Text only: no photos or agent names on this public page. */
  updates: { at: string; by: string; message: string }[];
};

async function publicUpdates(kind: OrderKind, id: number) {
  const rows = await orderUpdates(kind, id, { publicOnly: true });
  return rows.slice(0, 20).map((u) => ({
    at: u.createdAt.toISOString(),
    by: u.authorType === "owner" ? "Temantiket" : "Agen Temantiket",
    message: u.message,
  }));
}

// Tickets can be tracked once issued; before that the customer is still talking to us on WA.
const TICKET_STEPS: { key: BookingStatus; label: string }[] = [
  { key: "issued", label: "Tiket issued, e-ticket dikirim ke WhatsApp" },
  { key: "berangkat", label: "Sudah berangkat" },
  { key: "selesai", label: "Perjalanan selesai" },
];
const TICKET_LABEL: Partial<Record<BookingStatus, string>> = {
  issued: "Tiket sudah issued",
  berangkat: "Sudah berangkat",
  selesai: "Perjalanan selesai",
  perubahan: "Sedang diproses perubahan jadwal / refund",
};

/**
 * Full name for orders with a random code. Orders from before that have counting
 * codes that can be guessed, so they show the first name plus initials.
 */
function publicName(name: string, code: string): string {
  if (!isGuessableCode(code)) return name.trim();
  // Words like "-" or "(contoh)" are labels, not part of the name.
  const [first = "", ...rest] = name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w));
  return [first, ...rest.map((w) => `${w[0].toUpperCase()}.`)].join(" ");
}

async function peopleOf(
  kind: OrderKind,
  id: number,
  code: string,
): Promise<string[]> {
  const db = await getDb();
  const link = kind === "voa" ? schema.voaPassengers : schema.bookingPassengers;
  const orderId =
    kind === "voa"
      ? schema.voaPassengers.voaId
      : schema.bookingPassengers.bookingId;
  const rows = await db
    .select({ name: schema.passengers.fullName })
    .from(link)
    .innerJoin(schema.passengers, eq(schema.passengers.id, link.passengerId))
    .where(eq(orderId, id));
  return rows.map((r) => publicName(r.name, code));
}

async function holderOf(customerId: number, code: string): Promise<string> {
  const db = await getDb();
  const c = await db.query.customers.findFirst({
    where: eq(schema.customers.id, customerId),
    columns: { name: true },
  });
  return c ? publicName(c.name, code) : "";
}

/** Public order status. Names only: no phone numbers or passport data. */
export async function lacakOrder(rawCode: string): Promise<LacakResult | null> {
  const code = rawCode.trim().toUpperCase();
  if (ORDER_CODE.tiket.test(code)) return lacakTicket(code);
  if (!ORDER_CODE.voa.test(code)) return null;
  const db = await getDb();
  const v = await db.query.voaOrders.findFirst({
    where: eq(schema.voaOrders.code, code),
  });
  if (!v) return null;
  const idx = VOA_PUBLIC_STEPS.indexOf(v.status);
  return {
    kind: "voa",
    code: v.code,
    holder: await holderOf(v.customerId, v.code),
    pax: v.pax,
    people: await peopleOf("voa", v.id, v.code),
    status: v.status,
    statusLabel: voaStatusMeta[v.status].public,
    cancelled: v.status === "batal",
    steps: VOA_PUBLIC_STEPS.map((s, i) => ({
      key: s,
      label: voaStatusMeta[s].public,
      done: idx >= 0 && i < idx,
      current: i === idx,
    })),
    arrivalAt: v.arrivalAt?.toISOString() ?? null,
    docs: { passport: v.docsPassport, ticket: v.docsTicket },
    dpAt: v.dpAt?.toISOString() ?? null,
    flightNo: v.flightNo,
    route: null,
    airline: null,
    departAt: null,
    mandub: mandubStatusMeta[v.mandubStatus].label,
    updatedAt: v.updatedAt.toISOString(),
    updates: await publicUpdates("voa", v.id),
  };
}

async function lacakTicket(code: string): Promise<LacakResult | null> {
  const db = await getDb();
  const b = await db.query.bookings.findFirst({
    where: eq(schema.bookings.code, code),
  });
  const label = b && TICKET_LABEL[b.status];
  if (!b || !label) return null; // not issued yet (or cancelled)
  // "perubahan" sits after issued; show issued as done.
  const idx =
    b.status === "perubahan"
      ? 0
      : TICKET_STEPS.findIndex((s) => s.key === b.status);
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.bookingPassengers)
    .where(eq(schema.bookingPassengers.bookingId, b.id));
  return {
    kind: "tiket",
    code: b.code,
    holder: await holderOf(b.customerId, b.code),
    pax: n,
    people: await peopleOf("tiket", b.id, b.code),
    status: b.status,
    statusLabel: label,
    cancelled: false,
    steps: TICKET_STEPS.map((s, i) => ({
      key: s.key,
      label: s.label,
      done:
        i < idx ||
        (i === idx && (b.status === "selesai" || b.status === "perubahan")),
      current: i === idx && b.status !== "selesai" && b.status !== "perubahan",
    })),
    arrivalAt: null,
    docs: null,
    dpAt: null,
    flightNo: null,
    route: b.route,
    airline: b.airline,
    departAt: b.departAt?.toISOString() ?? null,
    mandub: "",
    updatedAt: b.updatedAt.toISOString(),
    updates: await publicUpdates("tiket", b.id),
  };
}
