import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";

export type PassportPhoto = {
  fileId: number;
  name: string;
  /** Photos get a thumbnail; PDF and HEIC can only be opened as a file. */
  isPhoto: boolean;
  shareToken: string;
};

const PHOTO_MIMES = ["image/jpeg", "image/png", "image/webp"];

/**
 * Latest passport file of every applicant, per VOA order. Never reads the file bytes.
 * Orders without chosen applicants use the customer's saved passengers, but only when
 * they all fit in the order: otherwise we can't tell who is travelling.
 */
export async function passportPhotosByOrder(
  orders: { id: number; customerId: number; pax: number }[],
): Promise<Map<number, PassportPhoto[]>> {
  const result = new Map<number, PassportPhoto[]>();
  if (orders.length === 0) return result;
  const db = await getDb();
  const p = schema.passengers;
  const [linked, saved] = await Promise.all([
    db
      .select({ voaId: schema.voaPassengers.voaId, id: p.id, name: p.fullName })
      .from(schema.voaPassengers)
      .innerJoin(p, eq(p.id, schema.voaPassengers.passengerId))
      .where(
        inArray(
          schema.voaPassengers.voaId,
          orders.map((o) => o.id),
        ),
      ),
    db
      .select({ customerId: p.customerId, id: p.id, name: p.fullName })
      .from(p)
      .where(inArray(p.customerId, [...new Set(orders.map((o) => o.customerId))])),
  ]);

  const people = new Map<number, { id: number; name: string }[]>();
  for (const o of orders) {
    const chosen = linked.filter((l) => l.voaId === o.id);
    const own = saved.filter((s) => s.customerId === o.customerId);
    people.set(o.id, chosen.length ? chosen : own.length <= o.pax ? own : []);
  }
  const ids = [...new Set([...people.values()].flat().map((x) => x.id))];
  if (ids.length === 0) return result;

  const files = await db
    .select({
      id: schema.files.id,
      passengerId: schema.files.passengerId,
      mime: schema.files.mime,
      shareToken: schema.files.shareToken,
    })
    .from(schema.files)
    .where(
      and(
        eq(schema.files.kind, "paspor"),
        inArray(schema.files.passengerId, ids),
      ),
    )
    .orderBy(desc(schema.files.id));

  for (const [orderId, list] of people) {
    const photos = list.flatMap((person) => {
      const f = files.find((x) => x.passengerId === person.id);
      return f
        ? [
            {
              fileId: f.id,
              name: person.name,
              isPhoto: PHOTO_MIMES.includes(f.mime),
              shareToken: f.shareToken,
            },
          ]
        : [];
    });
    if (photos.length) result.set(orderId, photos);
  }
  return result;
}