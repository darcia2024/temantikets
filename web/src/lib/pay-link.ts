import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

const TOKEN = /^[A-Za-z0-9_-]{20,40}$/;

/** The order behind a pay link or invoice link, or null. Both use the order's payToken. */
export async function findPayOrder(token: string) {
  if (!TOKEN.test(token)) return null;
  const db = await getDb();
  const b = await db.query.bookings.findFirst({
    where: eq(schema.bookings.payToken, token),
  });
  if (b) return { kind: "booking" as const, b };
  const v = await db.query.voaOrders.findFirst({
    where: eq(schema.voaOrders.payToken, token),
  });
  if (v) return { kind: "voa" as const, v };
  const s = await db.query.studentVisas.findFirst({
    where: eq(schema.studentVisas.payToken, token),
  });
  if (s) return { kind: "student" as const, s };
  return null;
}
