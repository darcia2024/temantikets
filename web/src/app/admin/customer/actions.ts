"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { audit, fail, guard } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { bool, reqStr, str } from "@/lib/form";
import {
  createLoginLink,
  memberNumber,
  normalizeReferralCode,
  revokeMemberSessions,
} from "@/lib/member";
import { normalizeWa } from "@/lib/phone";
import { pointBalance } from "@/lib/points";
import { appUrl, waLink } from "@/lib/wa";
import { orderLines } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { insertPayment } from "@/lib/payments";
import { getSettings } from "@/lib/settings";
import { memberCard } from "@/lib/card";
import { todayWib } from "@/lib/time";

/**
 * Redeemed points pay part of an order: the balance owed drops and no cash is counted.
 * Never spends more points than the order still needs.
 */
async function redeemOnOrder(customerId: number, order: string, wanted: number, note: string | null) {
  const settings = await getSettings();
  const value = settings.points.pointValueIdr;
  if (value <= 0) fail("Nilai 1 poin masih Rp0. Atur di Pengaturan.");
  const line = (await orderLines(settings, { customerId })).find((l) => `${l.kind}:${l.id}` === order);
  if (!line || line.status === "batal") fail("Order tidak ditemukan.");
  if (!line!.dueIdr) fail("Order ini tidak punya sisa tagihan.");
  const points = Math.min(wanted, Math.ceil(line!.dueIdr / value));
  const amount = Math.min(points * value, line!.dueIdr);
  const target =
    line!.kind === "tiket"
      ? { bookingId: line!.id }
      : line!.kind === "voa"
        ? { voaId: line!.id }
        : { studentVisaId: line!.id };
  const db = await getDb();
  const { payment, row, moved } = await db.transaction(async (tx) => {
    const { payment, moved } = await insertPayment(
      tx,
      target,
      { kind: "pelunasan", method: "poin", currency: "IDR", amount, note: `Tukar ${points} poin` },
      settings,
    );
    const [row] = await tx
      .insert(schema.pointLedger)
      .values({
        customerId,
        kind: "tukar",
        points: -points,
        // The tail lets a deleted payment give these points back.
        note: `${note ?? `Potong ${line!.code}`} · ${payment.receiptToken.slice(0, 8)}`,
      })
      .returning();
    return { payment, row, moved };
  });
  await audit("payment", payment.id, "create", null, payment);
  await audit("points", row.id, "create", null, row);
  return `${points} poin memotong ${line!.code} sebesar ${fmtMoney(amount, "IDR")}.${moved}`;
}

function customerFields(formData: FormData) {
  const wa = normalizeWa(str(formData, "wa"));
  if (!wa)
    fail(
      "Nomor WA tidak valid. Contoh: 0812..., +62..., atau nomor Mesir 01...",
    );
  const rawParent = str(formData, "waParent");
  const waParent = normalizeWa(rawParent);
  if (rawParent && !waParent) fail("Nomor WA orang tua tidak valid.");
  return {
    name: reqStr(formData, "name", "Nama"),
    wa,
    waParent,
    notes: str(formData, "notes"),
  };
}

export async function createCustomer(formData: FormData) {
  await requireOwner();
  await guard("/admin/customer/baru", async () => {
    const db = await getDb();
    const values = customerFields(formData);
    const existing = await db.query.customers.findFirst({
      where: eq(schema.customers.wa, values.wa),
    });
    if (existing)
      return `/admin/customer/${existing.id}?ok=${encodeURIComponent("Nomor ini sudah terdaftar, ini datanya.")}`;
    const [c] = await db
      .insert(schema.customers)
      .values({ ...values, source: "manual" })
      .returning();
    await audit("customer", c.id, "create", null, c);
    revalidatePath("/admin/customer");
    return `/admin/customer/${c.id}`;
  });
}

export async function updateCustomer(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/customer/${id}`;
  await guard(
    back,
    async () => {
      const db = await getDb();
      const values = {
        ...customerFields(formData),
        agentBank: str(formData, "agentBank")?.slice(0, 200) ?? null,
      };
      const taken = await db.query.customers.findFirst({
        where: eq(schema.customers.wa, values.wa),
      });
      if (taken && taken.id !== id)
        fail(`Nomor WA sudah dipakai customer lain (${taken.name}).`);
      const before = await db.query.customers.findFirst({
        where: eq(schema.customers.id, id),
      });
      const [after] = await db
        .update(schema.customers)
        .set(values)
        .where(eq(schema.customers.id, id))
        .returning();
      await audit("customer", id, "update", before, after);
      revalidatePath(back);
    },
    "Data customer disimpan.",
  );
}

export async function deleteCustomer(id: number) {
  await requireOwner();
  await guard(`/admin/customer/${id}`, async () => {
    const db = await getDb();
    const [b] = await db
      .select({ n: count() })
      .from(schema.bookings)
      .where(eq(schema.bookings.customerId, id));
    const [v] = await db
      .select({ n: count() })
      .from(schema.voaOrders)
      .where(eq(schema.voaOrders.customerId, id));
    const [s] = await db
      .select({ n: count() })
      .from(schema.studentVisas)
      .where(eq(schema.studentVisas.customerId, id));
    if (b.n > 0 || v.n > 0 || s.n > 0)
      fail(
        `Tidak bisa dihapus: customer ini punya ${b.n} booking, ${v.n} order VOA, dan ${s.n} order visa student. Riwayat transaksi harus tetap tersimpan.`,
      );
    const before = await db.query.customers.findFirst({
      where: eq(schema.customers.id, id),
    });
    if (!before) fail("Customer tidak ditemukan.");
    // Passengers cascade; requests keep their copy of name/WA (customer_id → null).
    await db.delete(schema.customers).where(eq(schema.customers.id, id));
    await audit("customer", id, "delete", before, null);
    revalidatePath("/admin/customer");
    return `/admin/customer?ok=${encodeURIComponent(`${before.name} dihapus.`)}`;
  });
}

// ---------- Member area ----------

/** Creates a one-time login link and opens WhatsApp with it, so the link never sits in a URL or log here. */
export async function sendLoginLink(customerId: number) {
  await requireOwner();
  const back = `/admin/customer/${customerId}`;
  await guard(back, async () => {
    const db = await getDb();
    const c = await db.query.customers.findFirst({
      where: eq(schema.customers.id, customerId),
    });
    if (!c) fail("Customer tidak ditemukan.");
    const link = await createLoginLink(c.id);
    await audit("customer", c.id, "login_link", null, { expiresInDays: 7 });
    return waLink(
      c.wa,
      `Assalamualaikum ${c.name}, ini link masuk ke akun Temantiket kamu:\n${link}\n\n` +
        `Di sana kamu bisa lihat e-ticket, OK to Board, poin, dan kirim bukti transfer. ` +
        `Link berlaku 7 hari dan hanya untuk kamu, jangan diteruskan ya.\n\n` +
        `${c.pinHash ? "" : "Setelah masuk, kamu diminta membuat PIN 6 angka. "}` +
        `Berikutnya masuk di ${appUrl("/akun/masuk")} pakai no. member ${memberNumber(c.id)} dan PIN kamu.\n\nSalam,\nTemantiket`,
    );
  });
}

export async function revokeLogins(customerId: number) {
  await requireOwner();
  await guard(
    `/admin/customer/${customerId}`,
    async () => {
      await revokeMemberSessions(customerId);
      await audit("customer", customerId, "revoke_logins", null, null);
    },
    "Customer ini dikeluarkan dari semua HP dan PIN-nya dihapus. Kirim link login baru kalau perlu.",
  );
}

export async function adjustPoints(customerId: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/customer/${customerId}`;
  await guard(
    back,
    async () => {
      const kind = str(formData, "kind") === "koreksi" ? "koreksi" : "tukar";
      const raw = Math.trunc(Number(str(formData, "points")));
      if (!Number.isFinite(raw) || raw === 0) fail("Isi jumlah poin.");
      // "Tukar" always spends; "koreksi" may go either way.
      const points = kind === "tukar" ? -Math.abs(raw) : raw;
      const balance = await pointBalance(customerId);
      if (balance + points < 0)
        fail(`Poin tidak cukup. Saldo sekarang ${balance}.`);
      const db = await getDb();
      const note = str(formData, "note")?.slice(0, 200) ?? null;
      const order = kind === "tukar" ? str(formData, "order") : null;
      if (order) {
        const msg = await redeemOnOrder(customerId, order, -points, note);
        revalidatePath("/admin", "layout");
        return `${back}?ok=${encodeURIComponent(msg)}`;
      }
      const [row] = await db
        .insert(schema.pointLedger)
        .values({ customerId, kind, points, note })
        .returning();
      await audit("points", row.id, "create", null, row);
      revalidatePath(back);
      return `${back}?ok=${encodeURIComponent("Poin dicatat.")}`;
    },
  );
}

/** The owner handed over a member card prize. */
export async function giveCardPrize(customerId: number, card: number, stamps: number) {
  await requireOwner();
  const back = `/admin/customer/${customerId}`;
  await guard(
    back,
    async () => {
      const settings = await getSettings();
      const mc = await memberCard(customerId, settings.cardRewards);
      const row = mc.prizes.find((p) => p.card === card && p.stamps === stamps);
      if (!row?.reached) fail("Cap customer ini belum cukup untuk hadiah itu.");
      if (row.claim) fail("Hadiah ini sudah dicatat.");
      const db = await getDb();
      const [c] = await db
        .insert(schema.cardClaims)
        .values({ customerId, card, stamps, prize: row.prize, givenOn: todayWib() })
        .onConflictDoNothing()
        .returning();
      if (!c) fail("Hadiah ini sudah dicatat.");
      await audit("card_claim", c.id, "create", null, c);
      revalidatePath(back);
      revalidatePath("/akun");
    },
    "Hadiah dicatat sudah dikasih.",
  );
}

export async function undoCardPrize(customerId: number, claimId: number) {
  await requireOwner();
  const back = `/admin/customer/${customerId}`;
  await guard(
    back,
    async () => {
      const db = await getDb();
      const [c] = await db
        .delete(schema.cardClaims)
        .where(and(eq(schema.cardClaims.id, claimId), eq(schema.cardClaims.customerId, customerId)))
        .returning();
      if (!c) fail("Catatan hadiah tidak ditemukan.");
      await audit("card_claim", c.id, "delete", c, null);
      revalidatePath(back);
      revalidatePath("/akun");
    },
    "Catatan hadiah dibatalkan.",
  );
}

export async function setReferrer(customerId: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/customer/${customerId}`;
  await guard(
    back,
    async () => {
      const db = await getDb();
      const code = normalizeReferralCode(str(formData, "code"));
      const referrer = code
        ? await db.query.customers.findFirst({
            where: eq(schema.customers.referralCode, code),
          })
        : null;
      if (str(formData, "code") && !referrer)
        fail("Kode ajakan tidak ditemukan.");
      if (referrer?.id === customerId)
        fail("Customer tidak bisa mengajak dirinya sendiri.");
      const before = await db.query.customers.findFirst({
        where: eq(schema.customers.id, customerId),
      });
      await db
        .update(schema.customers)
        .set({ referredById: referrer?.id ?? null })
        .where(eq(schema.customers.id, customerId));
      await audit(
        "customer",
        customerId,
        "referrer",
        { referredById: before?.referredById ?? null },
        { referredById: referrer?.id ?? null },
      );
      revalidatePath(back);
    },
    "Pengajak disimpan.",
  );
}

function passengerFields(formData: FormData) {
  return {
    fullName: reqStr(formData, "fullName", "Nama sesuai paspor").toUpperCase(),
    passportNo: str(formData, "passportNo")?.toUpperCase() ?? null,
    birthDate: str(formData, "birthDate"),
    passportExpiry: str(formData, "passportExpiry"),
    isStudent: bool(formData, "isStudent"),
  };
}

export async function addPassenger(customerId: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/customer/${customerId}`;
  await guard(
    back,
    async () => {
      const db = await getDb();
      const [p] = await db
        .insert(schema.passengers)
        .values({ customerId, ...passengerFields(formData) })
        .returning();
      await audit("passenger", p.id, "create", null, p);
      revalidatePath(back);
    },
    "Penumpang ditambahkan.",
  );
}

export async function updatePassenger(passengerId: number, formData: FormData) {
  await requireOwner();
  const db = await getDb();
  const before = await db.query.passengers.findFirst({
    where: eq(schema.passengers.id, passengerId),
  });
  const back = `/admin/customer/${before?.customerId ?? ""}`;
  await guard(
    back,
    async () => {
      if (!before) fail("Penumpang tidak ditemukan.");
      const [after] = await db
        .update(schema.passengers)
        .set(passengerFields(formData))
        .where(eq(schema.passengers.id, passengerId))
        .returning();
      await audit("passenger", passengerId, "update", before, after);
      revalidatePath(back);
    },
    "Data penumpang disimpan.",
  );
}

export async function deletePassenger(passengerId: number) {
  await requireOwner();
  const db = await getDb();
  const before = await db.query.passengers.findFirst({
    where: eq(schema.passengers.id, passengerId),
  });
  const back = `/admin/customer/${before?.customerId ?? ""}`;
  await guard(
    back,
    async () => {
      if (!before) fail("Penumpang tidak ditemukan.");
      const [b] = await db
        .select({ n: count() })
        .from(schema.bookingPassengers)
        .where(eq(schema.bookingPassengers.passengerId, passengerId));
      const [v] = await db
        .select({ n: count() })
        .from(schema.voaPassengers)
        .where(eq(schema.voaPassengers.passengerId, passengerId));
      const [s] = await db
        .select({ n: count() })
        .from(schema.studentVisas)
        .where(eq(schema.studentVisas.passengerId, passengerId));
      if (s.n > 0)
        fail(
          `${before.fullName} masih punya order Visa Entry Student, jadi datanya tidak dihapus.`,
        );
      if (b.n > 0 || v.n > 0)
        fail(
          `${before.fullName} masih tercatat di ${b.n} booking dan ${v.n} order VOA. Lepas dulu dari booking/order itu.`,
        );
      await db
        .delete(schema.passengers)
        .where(eq(schema.passengers.id, passengerId));
      await audit("passenger", passengerId, "delete", before, null);
      revalidatePath(back);
    },
    "Penumpang dihapus.",
  );
}
