import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

// In-memory database for the app's own getDb() (migrations run on first use).
process.env.PGLITE_DIR = "memory://";

const { getDb, schema } = await import("@/db");
const {
  addOrderUpdate,
  agentStepsFor,
  canAgentTrack,
  orderUpdates,
  TRACKING_ERRORS,
} = await import("@/lib/tracking");
const { lacakOrder } = await import("@/lib/lacak");

let agentId: number;
let otherAgentId: number;
let customerId: number;

beforeAll(async () => {
  const db = await getDb();
  const [agent] = await db
    .insert(schema.customers)
    .values({ name: "Agen Track", wa: "6281200007001", agentStatus: "aktif" })
    .returning();
  const [other] = await db
    .insert(schema.customers)
    .values({ name: "Agen Lain", wa: "6281200007002", agentStatus: "aktif" })
    .returning();
  const [cust] = await db
    .insert(schema.customers)
    .values({
      name: "Customer Track",
      wa: "6281200007003",
      referredById: agent.id,
    })
    .returning();
  agentId = agent.id;
  otherAgentId = other.id;
  customerId = cust.id;
});

describe("tracking rules", () => {
  it("lets only an active agent track their own customer's orders", () => {
    expect(
      canAgentTrack({ id: 1, agentStatus: "aktif" }, { referredById: 1 }),
    ).toBe(true);
    expect(
      canAgentTrack({ id: 1, agentStatus: "aktif" }, { referredById: 2 }),
    ).toBe(false);
    expect(
      canAgentTrack({ id: 1, agentStatus: "nonaktif" }, { referredById: 1 }),
    ).toBe(false);
    expect(
      canAgentTrack({ id: 1, agentStatus: "aktif" }, { referredById: null }),
    ).toBe(false);
  });

  it("offers agents only light steps, never money or issuing steps", () => {
    expect(agentStepsFor("tiket", "issued").map((s) => s.to)).toEqual([
      "berangkat",
    ]);
    expect(agentStepsFor("tiket", "dibayar")).toEqual([]);
    expect(agentStepsFor("voa", "konfirmasi").map((s) => s.to)).toEqual([
      "dokumen",
    ]);
    expect(agentStepsFor("voa", "dp")).toEqual([]);
    expect(agentStepsFor("voa", "otb_terbit")).toEqual([]);
  });
});

describe("order updates", () => {
  it("records agent notes and light steps, and refuses other agents", async () => {
    const db = await getDb();
    const [b] = await db
      .insert(schema.bookings)
      .values({
        code: "TIKET-DES26-901",
        customerId,
        route: "CGK-CAI",
        status: "issued",
      })
      .returning();

    const res = await addOrderUpdate({
      kind: "tiket",
      orderId: b.id,
      author: { type: "agent", agentId },
      message: null,
      stepTo: "berangkat",
    });
    expect(res).toEqual({ status: "berangkat", stepped: true });
    const after = await db.query.bookings.findFirst({
      where: eq(schema.bookings.id, b.id),
    });
    expect(after?.status).toBe("berangkat");

    // A step that doesn't fit the current status is refused.
    await expect(
      addOrderUpdate({
        kind: "tiket",
        orderId: b.id,
        author: { type: "agent", agentId },
        message: "x",
        stepTo: "issued",
      }),
    ).rejects.toThrow(TRACKING_ERRORS.tracking_langkah);

    // Another agent can't write on this order.
    await expect(
      addOrderUpdate({
        kind: "tiket",
        orderId: b.id,
        author: { type: "agent", agentId: otherAgentId },
        message: "Halo",
      }),
    ).rejects.toThrow(TRACKING_ERRORS.tracking_bukan);

    // Empty update is refused.
    await expect(
      addOrderUpdate({
        kind: "tiket",
        orderId: b.id,
        author: { type: "owner" },
        message: "  ",
      }),
    ).rejects.toThrow(TRACKING_ERRORS.tracking_kosong);

    const list = await orderUpdates("tiket", b.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      authorType: "agent",
      agentName: "Agen Track",
      statusTo: "berangkat",
    });
    expect(list[0].message).toBe("Customer sudah berangkat");
  });

  it("marks VOA documents received and keeps internal notes out of Lacak", async () => {
    const db = await getDb();
    const [v] = await db
      .insert(schema.voaOrders)
      .values({
        code: "VOA-DES26-901",
        customerId,
        pax: 2,
        status: "konfirmasi",
      })
      .returning();

    await addOrderUpdate({
      kind: "voa",
      orderId: v.id,
      author: { type: "agent", agentId },
      message: "Paspor dan tiket PP sudah saya terima.",
      stepTo: "dokumen",
    });
    const after = await db.query.voaOrders.findFirst({
      where: eq(schema.voaOrders.id, v.id),
    });
    expect(after).toMatchObject({
      status: "dokumen",
      docsPassport: true,
      docsTicket: true,
    });

    await addOrderUpdate({
      kind: "voa",
      orderId: v.id,
      author: { type: "owner" },
      message: "Catatan internal: cek ulang nama di paspor.",
      isPublic: false,
    });
    await addOrderUpdate({
      kind: "voa",
      orderId: v.id,
      author: { type: "owner" },
      message: "OK to Board sedang kami proses.",
    });

    expect(await orderUpdates("voa", v.id)).toHaveLength(3);
    const lacak = await lacakOrder("VOA-DES26-901");
    expect(lacak?.updates.map((u) => u.message)).toEqual([
      "OK to Board sedang kami proses.",
      "Paspor dan tiket PP sudah saya terima.",
    ]);
    // No agent names on the public page.
    expect(lacak?.updates.map((u) => u.by)).toEqual([
      "Temantiket",
      "Agen Temantiket",
    ]);
  });
});
