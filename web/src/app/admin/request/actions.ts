"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { audit, fail, guard } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { nextCode } from "@/lib/codes";
import { bool, int, reqStr, str } from "@/lib/form";
import { normalizeReferralCode } from "@/lib/member";
import { normalizeWa } from "@/lib/phone";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

function requestFields(formData: FormData) {
  const wa = normalizeWa(str(formData, "wa"));
  if (!wa) fail("Nomor WA tidak valid. Contoh: 0812..., +62..., atau 01...");
  const route = str(formData, "route") ?? "CGK-CAI";
  if (!["CGK-CAI", "CAI-CGK"].includes(route)) fail("Rute tidak valid.");
  const departDate = reqStr(formData, "departDate", "Tanggal berangkat");
  const returnDate = str(formData, "returnDate");
  if (!DAY.test(departDate) || (returnDate && !DAY.test(returnDate))) fail("Format tanggal tidak valid.");
  if (returnDate && returnDate < departDate) fail("Tanggal pulang tidak boleh sebelum berangkat.");
  const priority = str(formData, "priority") ?? "termurah";
  return {
    name: reqStr(formData, "name", "Nama").slice(0, 120),
    wa,
    route,
    departDate,
    returnDate,
    flexDays: Math.min(Math.max(int(formData, "flexDays", 0), 0), 14),
    pax: Math.min(Math.max(int(formData, "pax", 1), 1), 99),
    priority: ["termurah", "bagasi", "tercepat", "maskapai"].includes(priority) ? priority : "termurah",
    wantsVoa: bool(formData, "wantsVoa"),
    notes: str(formData, "notes")?.slice(0, 1000) ?? null,
    referralCode: normalizeReferralCode(str(formData, "referralCode")),
  };
}

/** A request that came in by chat or phone, typed in by the owner. */
export async function createRequest(formData: FormData) {
  await requireOwner();
  await guard("/admin/request", async () => {
    const values = requestFields(formData);
    const db = await getDb();
    const r = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(schema.ticketRequests)
        .values({ ...values, code: await nextCode(tx, "REQ") })
        .returning();
      return row;
    });
    await audit("request", r.id, "create", null, r);
    revalidatePath("/admin");
    return `/admin/request?ok=${encodeURIComponent(`Request ${r.code} dicatat.`)}`;
  });
}

export async function updateRequest(requestId: number, formData: FormData) {
  await requireOwner();
  await guard(
    "/admin/request",
    async () => {
      const values = requestFields(formData);
      const db = await getDb();
      const before = await db.query.ticketRequests.findFirst({
        where: eq(schema.ticketRequests.id, requestId),
      });
      if (!before) fail("Request tidak ditemukan.");
      const [after] = await db
        .update(schema.ticketRequests)
        .set(values)
        .where(eq(schema.ticketRequests.id, requestId))
        .returning();
      await audit("request", requestId, "update", before, after);
      revalidatePath("/admin/request");
      revalidatePath("/admin");
    },
    "Request disimpan.",
  );
}

/** Turn a public request into a booking draft, creating the customer if needed. */
export async function processRequest(requestId: number) {
  await requireOwner();
  await guard("/admin/request", async () => {
    const db = await getDb();
    const r = await db.query.ticketRequests.findFirst({
      where: eq(schema.ticketRequests.id, requestId),
    });
    if (!r) fail("Request tidak ditemukan.");
    let customerId = r.customerId;
    if (!customerId) {
      const existing = await db.query.customers.findFirst({
        where: eq(schema.customers.wa, r.wa),
      });
      if (existing) {
        customerId = existing.id;
      } else {
        // A referral only counts for a brand-new customer.
        const referrer = r.referralCode
          ? await db.query.customers.findFirst({
              where: eq(schema.customers.referralCode, r.referralCode),
            })
          : null;
        const [c] = await db
          .insert(schema.customers)
          .values({
            name: r.name,
            wa: r.wa,
            source: "web",
            referredById: referrer?.id ?? null,
          })
          .returning();
        await audit("customer", c.id, "create", null, c);
        customerId = c.id;
      }
      await db
        .update(schema.ticketRequests)
        .set({ customerId })
        .where(eq(schema.ticketRequests.id, r.id));
    }
    return `/admin/tiket/baru?customer=${customerId}&request=${r.id}`;
  });
}

export async function closeRequest(requestId: number, formData: FormData) {
  await requireOwner();
  await guard(
    "/admin/request",
    async () => {
      const status = formData.get("status") === "selesai" ? "selesai" : "batal";
      const db = await getDb();
      const [r] = await db
        .update(schema.ticketRequests)
        .set({ status })
        .where(eq(schema.ticketRequests.id, requestId))
        .returning();
      if (!r) fail("Request tidak ditemukan.");
      await audit("request", requestId, `status:${status}`, null, { status });
      revalidatePath("/admin/request");
      revalidatePath("/admin");
    },
    "Request ditutup.",
  );
}
