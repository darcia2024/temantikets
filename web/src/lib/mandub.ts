import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { MANDUB_STATUS, type MandubStatus } from "@/db/schema";
import { audit, fail } from "./action";

/**
 * Sets the pick-up status at Cairo airport. It also moves a paid order along, so the
 * tracking page stays in sync. Used by the Mandub board and by the owner's order page.
 */
export async function setMandub(
  voaId: number,
  to: MandubStatus,
  note: string | null | undefined,
  actor: "owner" | "mandub",
) {
  if (!MANDUB_STATUS.includes(to)) fail("Status tidak valid.");
  const db = await getDb();
  const v = await db.query.voaOrders.findFirst({ where: eq(schema.voaOrders.id, voaId) });
  if (!v || v.status === "batal") fail("Order tidak ditemukan atau sudah dibatalkan.");
  const synced =
    to === "keluar" ? "selesai" : to === "menunggu_gate" || to === "voa_beres" ? "dijemput" : v.status;
  // Saving only a note must not move the order.
  const status = to !== v.mandubStatus && ["lunas", "dijemput", "selesai"].includes(v.status) ? synced : v.status;
  // undefined: keep the note that is there.
  const mandubNote = note === undefined ? v.mandubNote : note;
  await db
    .update(schema.voaOrders)
    .set({ mandubStatus: to, mandubNote, status, updatedAt: new Date() })
    .where(eq(schema.voaOrders.id, voaId));
  await audit(
    "voa",
    voaId,
    `mandub:${v.mandubStatus}->${to}`,
    { mandubStatus: v.mandubStatus, status: v.status, mandubNote: v.mandubNote },
    { mandubStatus: to, status, mandubNote },
    actor,
  );
  return v;
}
