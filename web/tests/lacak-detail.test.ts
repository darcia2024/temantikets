import { describe, expect, it } from "vitest";

process.env.PGLITE_DIR = "memory://";

const { getDb, schema } = await import("@/db");
const { lacakOrder } = await import("@/lib/lacak");
const { unlockLacak } = await import("@/lib/lacak-detail");

describe("lacak passenger details", () => {
  it("shows names but no passport data until passport and birth date both match", async () => {
    const db = await getDb();
    const [c] = await db
      .insert(schema.customers)
      .values({ name: "Siti Nur Aini", wa: "6281200008001" })
      .returning();
    const [p] = await db
      .insert(schema.passengers)
      .values({
        customerId: c.id,
        fullName: "Siti Nur Aini",
        passportNo: "X1234567",
        birthDate: "1990-02-03",
      })
      .returning();
    const [v] = await db
      .insert(schema.voaOrders)
      .values({ code: "VOA-DES26-801", customerId: c.id, pax: 1 })
      .returning();
    await db
      .insert(schema.voaPassengers)
      .values({ voaId: v.id, passengerId: p.id });

    const pub = await lacakOrder("VOA-DES26-801");
    // Counting code: anyone can guess it, so names are shortened.
    expect(pub).toMatchObject({ holder: "Siti N. A.", people: ["Siti N. A."] });
    expect(JSON.stringify(pub)).not.toContain("X1234567");
    expect(JSON.stringify(pub)).not.toContain("1990-02-03");
    expect(JSON.stringify(pub)).not.toContain("6281200008001");

    expect(
      await unlockLacak("VOA-DES26-801", "X1234567", "1990-02-04"),
    ).toBeNull();
    expect(
      await unlockLacak("VOA-DES26-801", "X0000000", "1990-02-03"),
    ).toBeNull();
    const ok = await unlockLacak("voa-des26-801", "x 1234567", "1990-02-03");
    expect(ok?.passengers.map((x) => x.fullName)).toEqual(["Siti Nur Aini"]);

    // Random ending: full names, still no passport or phone data.
    await db.update(schema.voaOrders).set({ code: "VOA-DES26-801-K7PM" });
    const full = await lacakOrder("voa-des26-801-k7pm");
    expect(full).toMatchObject({
      holder: "Siti Nur Aini",
      people: ["Siti Nur Aini"],
    });
    expect(JSON.stringify(full)).not.toMatch(
      /X1234567|1990-02-03|6281200008001/,
    );
  });
});
