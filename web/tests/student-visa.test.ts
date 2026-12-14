import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

// In-memory database for the app's own getDb() (migrations run on first use).
process.env.PGLITE_DIR = "memory://";

const { getDb, schema } = await import("@/db");
const { nextCode, ORDER_CODE } = await import("@/lib/codes");
const { lacakOrder } = await import("@/lib/lacak");
const { unlockLacak } = await import("@/lib/lacak-detail");
const { insertPayment, orderBalance } = await import("@/lib/payments");
const { getSettings } = await import("@/lib/settings");
const { isSubmissionDay, nextSubmissionDay, visaEstimate } =
  await import("@/lib/student-visa");

const SECRET = {
  wa: "6281200009101",
  passportNo: "X7654321",
  birthDate: "2004-05-06",
  address: "Jalan Contoh 12, Bandung",
  issue: "Cap legalisir kurang jelas",
};
let id: number;
let code: string;

beforeAll(async () => {
  const db = await getDb();
  const [c] = await db
    .insert(schema.customers)
    .values({ name: "Wali Contoh", wa: SECRET.wa })
    .returning();
  const [p] = await db
    .insert(schema.passengers)
    .values({
      customerId: c.id,
      fullName: "AHMAD CONTOH",
      passportNo: SECRET.passportNo,
      birthDate: SECRET.birthDate,
    })
    .returning();
  const [s] = await db
    .insert(schema.studentVisas)
    .values({
      code: await db.transaction((tx) => nextCode(tx, "STUDENT")),
      customerId: c.id,
      passengerId: p.id,
      priceIdr: 1_300_000,
      shippingAddress: SECRET.address,
      recipientWa: SECRET.wa,
      issue: SECRET.issue,
      status: "berkas",
    })
    .returning();
  id = s.id;
  code = s.code;
});

describe("student visa", () => {
  it("gets its own hard-to-guess code", () => {
    expect(code).toMatch(/^STUDENT-/);
    expect(ORDER_CODE.student.test(code)).toBe(true);
    expect(ORDER_CODE.voa.test(code)).toBe(false);
    expect(ORDER_CODE.tiket.test(code)).toBe(false);
  });

  it("takes papers in from Monday to Thursday only", () => {
    expect(isSubmissionDay("2026-12-14")).toBe(true); // Monday
    expect(isSubmissionDay("2026-12-17")).toBe(true); // Thursday
    expect(isSubmissionDay("2026-12-18")).toBe(false); // Friday
    expect(isSubmissionDay("2026-12-20")).toBe(false); // Sunday
    expect(nextSubmissionDay("2026-12-18")).toBe("2026-12-21");
    expect(nextSubmissionDay("2026-12-15")).toBe("2026-12-15");
  });

  it("estimates one week on the Jakarta calendar", () => {
    // 22:00 UTC on the 14th is already the 15th in Jakarta.
    expect(visaEstimate(new Date("2026-12-14T22:00:00Z"))).toBe("2026-12-22");
  });

  it("shows names publicly, never contact, passport, address or the problem's text", async () => {
    const r = await lacakOrder(code);
    expect(r).toMatchObject({
      kind: "student",
      holder: "Wali Contoh",
      people: ["AHMAD CONTOH"],
      student: { issue: true, trackingNo: null },
    });
    const json = JSON.stringify(r);
    for (const secret of Object.values(SECRET))
      expect(json).not.toContain(secret);
  });

  it("opens the applicant's data only with the right passport and birth date", async () => {
    expect(await unlockLacak(code, SECRET.passportNo, "2000-01-01")).toBeNull();
    const ok = await unlockLacak(code, SECRET.passportNo, SECRET.birthDate);
    expect(ok?.passengers).toHaveLength(1);
  });

  it("moves to paid only once the fee is paid in full", async () => {
    const db = await getDb();
    const settings = await getSettings();
    expect((await orderBalance({ studentVisaId: id }, settings)).due).toBe(
      1_300_000,
    );
    await db.transaction((tx) =>
      insertPayment(
        tx,
        { studentVisaId: id },
        {
          kind: "penuh",
          method: "transfer",
          currency: "IDR",
          amount: 1_300_000,
        },
        settings,
      ),
    );
    const after = await db.query.studentVisas.findFirst({
      where: eq(schema.studentVisas.id, id),
    });
    expect(after?.status).toBe("dibayar");
    expect(after?.paidAt).not.toBeNull();
    expect((await orderBalance({ studentVisaId: id }, settings)).due).toBe(0);
  });

  it("a file or payment belongs to exactly one order", async () => {
    const db = await getDb();
    await expect(
      db.insert(schema.payments).values({
        kind: "penuh",
        method: "transfer",
        currency: "IDR",
        amount: 1,
        receiptToken: "x".repeat(24),
      } as typeof schema.payments.$inferInsert),
    ).rejects.toThrow();
  });
});