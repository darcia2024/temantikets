import { describe, expect, it } from "vitest";
import type { FlightSegment } from "@/db/schema";

process.env.PGLITE_DIR = "memory://";

const { getDb, schema } = await import("@/db");
const { flightsToCairo } = await import("@/lib/itinerary");
const { lacakOrder } = await import("@/lib/lacak");

const f = (
  flightNo: string,
  from: string,
  to: string,
  depart: string,
  arrive: string,
): FlightSegment => ({ flightNo, from, to, depart, arrive });

const out1 = f("EY475", "CGK", "AUH", "2027-01-15T00:40", "2027-01-15T06:10");
const out2 = f("EY715", "AUH", "CAI", "2027-01-15T14:30", "2027-01-15T16:45");
const back1 = f("EY716", "CAI", "AUH", "2027-02-20T18:00", "2027-02-20T23:40");
const back2 = f("EY474", "AUH", "CGK", "2027-02-21T02:30", "2027-02-21T13:40");

describe("flights to Cairo", () => {
  it("keeps the transits and drops the return flight", () => {
    expect(flightsToCairo([out1, out2, back1, back2])).toEqual([out1, out2]);
    expect(flightsToCairo([back1, back2])).toEqual([]);
    expect(flightsToCairo([])).toEqual([]);
  });

  it("drops the earlier trip home for someone who flies from Cairo and back", () => {
    const home = f("MS1", "CAI", "CGK", "2026-12-01T10:00", "2026-12-02T04:00");
    expect(flightsToCairo([home, out1, out2])).toEqual([out1, out2]);
  });

  it("shows them in Lacak, from the order itself or its linked ticket", async () => {
    const db = await getDb();
    const [c] = await db
      .insert(schema.customers)
      .values({ name: "Tes Terbang", wa: "6281200009001" })
      .returning();
    const [b] = await db
      .insert(schema.bookings)
      .values({
        code: "TIKET-JAN27-801",
        customerId: c.id,
        route: "CGK-CAI",
        segments: [out1, out2, back1, back2],
      })
      .returning();
    const arrivalAt = new Date("2027-01-15T14:45:00Z"); // 16.45 in Cairo
    await db.insert(schema.voaOrders).values([
      { code: "VOA-JAN27-801", customerId: c.id, segments: [out1, out2] },
      { code: "VOA-JAN27-802", customerId: c.id, bookingId: b.id, arrivalAt },
      // The ticket lands at another time than the order says: leave it out.
      {
        code: "VOA-JAN27-803",
        customerId: c.id,
        bookingId: b.id,
        arrivalAt: new Date("2027-01-16T14:45:00Z"),
      },
      { code: "VOA-JAN27-804", customerId: c.id, arrivalAt },
    ]);
    const nos = async (code: string) =>
      (await lacakOrder(code))?.flights.map((s) => s.flightNo);
    expect(await nos("VOA-JAN27-801")).toEqual(["EY475", "EY715"]);
    expect(await nos("VOA-JAN27-802")).toEqual(["EY475", "EY715"]);
    expect(await nos("VOA-JAN27-803")).toEqual([]);
    expect(await nos("VOA-JAN27-804")).toEqual([]);
  });
});