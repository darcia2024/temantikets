import { beforeAll, describe, expect, it } from "vitest";
import sharp from "sharp";

process.env.PGLITE_DIR = "memory://";

const { getDb, schema } = await import("@/db");
const { passportPhotosByOrder } = await import("@/lib/passport-photos");

let customerId: number;
let ani: number;
let budi: number;
let png: Buffer;

async function order(code: string, pax: number, people: number[] = []) {
  const db = await getDb();
  const [v] = await db
    .insert(schema.voaOrders)
    .values({ code, customerId, pax })
    .returning();
  if (people.length)
    await db
      .insert(schema.voaPassengers)
      .values(people.map((passengerId) => ({ voaId: v.id, passengerId })));
  return v;
}

async function passport(passengerId: number, token: string, mime = "image/png") {
  const db = await getDb();
  const [f] = await db
    .insert(schema.files)
    .values({ kind: "paspor", passengerId, filename: "p", mime, size: png.length, data: png, shareToken: token })
    .returning({ id: schema.files.id });
  return f.id;
}

beforeAll(async () => {
  png = await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#369" } }).png().toBuffer();
  const db = await getDb();
  const [c] = await db.insert(schema.customers).values({ name: "Paspor Tes", wa: "6281200009001" }).returning();
  customerId = c.id;
  const rows = await db
    .insert(schema.passengers)
    .values([{ customerId, fullName: "ANI" }, { customerId, fullName: "BUDI" }])
    .returning();
  [ani, budi] = rows.map((r) => r.id);
});

describe("passport photos in the VOA list", () => {
  it("shows the latest photo of the chosen applicants only", async () => {
    await passport(ani, "a".repeat(24));
    const newest = await passport(ani, "b".repeat(24));
    await passport(budi, "c".repeat(24), "application/pdf");
    const v = await order("VOA-DES26-901", 1, [ani]);
    const photos = (await passportPhotosByOrder([v])).get(v.id)!;
    expect(photos.map((p) => [p.name, p.fileId, p.isPhoto])).toEqual([["ANI", newest, true]]);
  });

  it("uses saved passengers only when they all fit in the order", async () => {
    const two = await order("VOA-DES26-902", 2);
    const one = await order("VOA-DES26-903", 1);
    const map = await passportPhotosByOrder([two, one]);
    expect(map.get(two.id)!.map((p) => [p.name, p.isPhoto])).toEqual([["ANI", true], ["BUDI", false]]);
    expect(map.has(one.id)).toBe(false);
  });
});