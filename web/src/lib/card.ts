import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { CARD_SLOTS, cardState, prizeList, type CardReward, type Stamp } from "./member-card";

// A ticket earns its stamp once issued; a visa once it is done.
const STAMPED_TICKET = ["issued", "perubahan", "berangkat", "selesai"] as const;

/** A customer's member card: the stamps on the card in use and every prize with its claim. */
export async function memberCard(customerId: number, rewards: CardReward[]) {
  const db = await getDb();
  const [tickets, voas, students, claims] = await Promise.all([
    db
      .select({ route: schema.bookings.route, at: schema.bookings.createdAt })
      .from(schema.bookings)
      .where(and(eq(schema.bookings.customerId, customerId), inArray(schema.bookings.status, [...STAMPED_TICKET]))),
    db
      .select({ at: schema.voaOrders.createdAt })
      .from(schema.voaOrders)
      .where(and(eq(schema.voaOrders.customerId, customerId), eq(schema.voaOrders.status, "selesai"))),
    db
      .select({ at: schema.studentVisas.createdAt })
      .from(schema.studentVisas)
      .where(and(eq(schema.studentVisas.customerId, customerId), eq(schema.studentVisas.status, "selesai"))),
    db
      .select({
        id: schema.cardClaims.id,
        card: schema.cardClaims.card,
        stamps: schema.cardClaims.stamps,
        prize: schema.cardClaims.prize,
        givenOn: schema.cardClaims.givenOn,
      })
      .from(schema.cardClaims)
      .where(eq(schema.cardClaims.customerId, customerId))
      .orderBy(asc(schema.cardClaims.card), asc(schema.cardClaims.stamps)),
  ]);
  // Oldest first, so the first box holds the first order.
  const all: (Stamp & { at: Date })[] = [
    ...tickets.map((t) => ({ kind: "tiket" as const, label: `Tiket ${t.route}`, at: t.at })),
    ...voas.map((v) => ({ kind: "voa" as const, label: "Visa on Arrival", at: v.at })),
    ...students.map((s) => ({ kind: "student" as const, label: "Visa Entry Student", at: s.at })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const sorted = [...rewards].sort((a, b) => a.stamps - b.stamps);
  const state = cardState(all.length, sorted);
  return {
    total: all.length,
    card: state.card,
    inCard: state.inCard,
    stamps: all.slice((state.card - 1) * CARD_SLOTS, state.card * CARD_SLOTS).map(({ kind, label }) => ({ kind, label })),
    prizes: prizeList(all.length, sorted, claims),
  };
}