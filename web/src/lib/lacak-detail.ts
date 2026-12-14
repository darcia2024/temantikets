import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ORDER_CODE } from "./codes";

async function findOrder(code: string) {
  const db = await getDb();
  if (ORDER_CODE.voa.test(code)) {
    const v = await db.query.voaOrders.findFirst({
      where: eq(schema.voaOrders.code, code),
    });
    if (!v) return null;
    const rows = await db
      .select({ p: schema.passengers })
      .from(schema.voaPassengers)
      .innerJoin(
        schema.passengers,
        eq(schema.passengers.id, schema.voaPassengers.passengerId),
      )
      .where(eq(schema.voaPassengers.voaId, v.id));
    const booking = v.bookingId
      ? await db.query.bookings.findFirst({
          where: eq(schema.bookings.id, v.bookingId),
        })
      : undefined;
    return { passengers: rows.map((r) => r.p), booking };
  }
  if (ORDER_CODE.student.test(code)) {
    const s = await db.query.studentVisas.findFirst({
      where: eq(schema.studentVisas.code, code),
    });
    const p =
      s &&
      (await db.query.passengers.findFirst({
        where: eq(schema.passengers.id, s.passengerId),
      }));
    return p ? { passengers: [p], booking: undefined } : null;
  }
  if (!ORDER_CODE.tiket.test(code)) return null;
  const booking = await db.query.bookings.findFirst({
    where: eq(schema.bookings.code, code),
  });
  if (!booking) return null;
  const rows = await db
    .select({ p: schema.passengers })
    .from(schema.bookingPassengers)
    .innerJoin(
      schema.passengers,
      eq(schema.passengers.id, schema.bookingPassengers.passengerId),
    )
    .where(eq(schema.bookingPassengers.bookingId, booking.id));
  return { passengers: rows.map((r) => r.p), booking };
}

const clean = (s: string) => s.replace(/[^A-Za-z0-9]/g, "").toUpperCase();

/**
 * Full passenger and flight details of an order. Order codes are guessable, so this needs
 * the passport number AND birth date of one of the passengers. Returns null otherwise.
 */
export async function unlockLacak(
  rawCode: string,
  passportNo: string,
  birthDate: string,
) {
  const order = await findOrder(rawCode.trim().toUpperCase());
  const wanted = clean(passportNo);
  if (!order || !wanted || !birthDate) return null;
  const match = order.passengers.some(
    (p) =>
      p.passportNo &&
      clean(p.passportNo) === wanted &&
      p.birthDate === birthDate,
  );
  return match ? order : null;
}
