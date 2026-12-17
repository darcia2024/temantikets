"use server";

import { and, eq, inArray, isNotNull, like } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { CURRENCIES, type Currency } from "@/db/schema";
import { audit, fail, guard } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { str } from "@/lib/form";
import { parseAmount } from "@/lib/money";
import {
  insertPayment,
  stepBack,
  type NewPayment,
  type PayTarget,
  type PaymentKind,
} from "@/lib/payments";
import { getSettings, saveSettings, type Settings } from "@/lib/settings";
import { syncVoaCharge } from "@/lib/suppliers";
import { syncVoaPickup } from "@/lib/agent-missions";
import { localToUtc, todayWib, TZ_WIB } from "@/lib/time";

/** The day the money came in. Empty or today means right now, so the time stays real. */
function receivedDate(formData: FormData): Date | undefined {
  const day = str(formData, "receivedOn");
  if (!day || day === todayWib()) return undefined;
  const at = /^\d{4}-\d{2}-\d{2}$/.test(day) ? localToUtc(`${day}T12:00`, TZ_WIB) : null;
  if (!at || Number.isNaN(at.getTime())) fail("Tanggal uang masuk tidak valid.");
  if (day > todayWib()) fail("Tanggal uang masuk tidak boleh lewat dari hari ini.");
  return at;
}

function cashHolder(formData: FormData, settings: Settings): string {
  const who = str(formData, "receivedBy") ?? "owner";
  if (!settings.cashHolders.includes(who))
    fail("Pemegang kas tidak dikenal. Atur di halaman Kas.");
  return who;
}

export async function recordPayment(
  target: PayTarget,
  back: string,
  formData: FormData,
) {
  await requireOwner();
  if (!back.startsWith("/admin/")) fail("Halaman tidak valid.");
  await guard(back, async () => {
    const db = await getDb();
    const amount = parseAmount(formData.get("amount"));
    if (!amount || amount <= 0) fail("Nominal pembayaran harus lebih dari 0.");
    const currency = (str(formData, "currency") ?? "IDR") as Currency;
    if (!CURRENCIES.includes(currency)) fail("Mata uang tidak valid.");
    const method = str(formData, "method") ?? "transfer";
    if (!["transfer", "tunai", "gateway"].includes(method))
      fail("Metode tidak valid.");
    const kind = str(formData, "kind") ?? "penuh";
    if (!["dp", "pelunasan", "penuh", "refund"].includes(kind))
      fail("Jenis pembayaran tidak valid.");
    const settings = await getSettings();
    const receivedBy = method === "tunai" ? cashHolder(formData, settings) : "owner";
    const receivedAt = receivedDate(formData);

    const result = await db.transaction((tx) =>
      insertPayment(
        tx,
        target,
        {
          kind: kind as PaymentKind,
          method: method as NewPayment["method"],
          currency,
          amount,
          receivedBy,
          receivedAt,
          note: str(formData, "note"),
        },
        settings,
      ),
    );
    const { payment, moved } = result;
    // A VOA cancelled by a refund no longer pays its pickup agent.
    if ("cancelledVoa" in result && result.cancelledVoa) {
      await syncVoaPickup(result.cancelledVoa, settings.agentMissions);
      await audit("voa", result.cancelledVoa, "status:refund->batal", null, { status: "batal", cancelReason: "Refund" });
    }
    await audit("payment", payment.id, "create", null, payment);
    revalidatePath(back);
    revalidatePath("/admin/kas");
    revalidatePath("/admin/supplier");
    return `${back}?ok=${encodeURIComponent(`Pembayaran tercatat.${moved}`)}`;
  });
}

/** Owner accepts a customer's transfer receipt: it becomes a normal payment. */
export async function acceptProof(
  proofId: number,
  back: string,
  formData: FormData,
) {
  await requireOwner();
  if (!back.startsWith("/admin/")) fail("Halaman tidak valid.");
  await guard(back, async () => {
    const db = await getDb();
    const proof = await db.query.paymentProofs.findFirst({
      where: eq(schema.paymentProofs.id, proofId),
    });
    if (!proof) fail("Bukti transfer tidak ditemukan.");
    if (proof.status !== "menunggu") fail("Bukti ini sudah diproses.");
    const amount = parseAmount(formData.get("amount")) ?? proof.amount;
    if (!amount || amount <= 0) fail("Nominal harus lebih dari 0.");
    const currency = (str(formData, "currency") ?? proof.currency) as Currency;
    if (!CURRENCIES.includes(currency)) fail("Mata uang tidak valid.");
    const kind = str(formData, "kind") ?? "penuh";
    if (!["dp", "pelunasan", "penuh"].includes(kind))
      fail("Jenis pembayaran tidak valid.");
    const settings = await getSettings();
    const target = {
      bookingId: proof.bookingId ?? undefined,
      voaId: proof.voaId ?? undefined,
      studentVisaId: proof.studentVisaId ?? undefined,
    };
    const result = await db.transaction(async (tx) => {
      // Claim the proof first so a double tap cannot record the payment twice.
      const [claimed] = await tx
        .update(schema.paymentProofs)
        .set({ status: "diterima", reviewedAt: new Date() })
        .where(
          and(
            eq(schema.paymentProofs.id, proofId),
            eq(schema.paymentProofs.status, "menunggu"),
          ),
        )
        .returning({ status: schema.paymentProofs.status });
      if (!claimed) fail("Bukti ini sudah diproses.");
      const r = await insertPayment(
        tx,
        target,
        {
          kind: kind as PaymentKind,
          method: "transfer",
          currency,
          amount,
          note: `Bukti transfer${proof.payerName ? ` dari ${proof.payerName}` : ""}${proof.note ? `: ${proof.note}` : ""}`.slice(
            0,
            500,
          ),
        },
        settings,
      );
      await tx
        .update(schema.paymentProofs)
        .set({ paymentId: r.payment.id })
        .where(eq(schema.paymentProofs.id, proofId));
      return r;
    });
    await audit(
      "payment_proof",
      proofId,
      "accept",
      { status: "menunggu" },
      { status: "diterima", paymentId: result.payment.id },
    );
    await audit("payment", result.payment.id, "create", null, result.payment);
    revalidatePath(back);
    revalidatePath("/admin");
    return `${back}?ok=${encodeURIComponent(`Bukti diterima, pembayaran tercatat.${result.moved}`)}`;
  });
}

export async function rejectProof(
  proofId: number,
  back: string,
  formData: FormData,
) {
  await requireOwner();
  if (!back.startsWith("/admin/")) fail("Halaman tidak valid.");
  await guard(
    back,
    async () => {
      const db = await getDb();
      const reason = str(formData, "reason");
      if (!reason) fail("Isi alasan penolakan (customer akan melihatnya).");
      const [row] = await db
        .update(schema.paymentProofs)
        .set({
          status: "ditolak",
          rejectReason: reason.slice(0, 300),
          reviewedAt: new Date(),
        })
        .where(
          and(
            eq(schema.paymentProofs.id, proofId),
            eq(schema.paymentProofs.status, "menunggu"),
          ),
        )
        .returning();
      if (!row) fail("Bukti ini sudah diproses.");
      await audit(
        "payment_proof",
        proofId,
        "reject",
        { status: "menunggu" },
        { status: "ditolak", rejectReason: row.rejectReason },
      );
      revalidatePath(back);
      revalidatePath("/admin");
    },
    "Bukti transfer ditolak.",
  );
}

/** Date, cash holder and note. The amount decides the order status, so that is delete and record again. */
export async function updatePayment(paymentId: number, back: string, formData: FormData) {
  await requireOwner();
  if (!back.startsWith("/admin/")) fail("Halaman tidak valid.");
  await guard(
    back,
    async () => {
      const db = await getDb();
      const before = await db.query.payments.findFirst({ where: eq(schema.payments.id, paymentId) });
      if (!before) fail("Pembayaran tidak ditemukan.");
      const day = str(formData, "receivedOn");
      if (!day) fail("Isi tanggal uang masuk.");
      const sameDay = day === todayWib(before.receivedAt);
      const [after] = await db
        .update(schema.payments)
        .set({
          ...(sameDay ? {} : { receivedAt: receivedDate(formData) ?? new Date() }),
          ...(before.method === "tunai" && str(formData, "receivedBy") !== before.receivedBy
            ? { receivedBy: cashHolder(formData, await getSettings()) }
            : {}),
          note: str(formData, "note")?.slice(0, 500) ?? null,
        })
        .where(eq(schema.payments.id, paymentId))
        .returning();
      await audit("payment", paymentId, "update", before, after);
      revalidatePath(back);
      revalidatePath("/admin", "layout");
    },
    "Catatan pembayaran disimpan.",
  );
}

/** For entry mistakes. Order status is not rolled back automatically. */
export async function deletePayment(paymentId: number, back: string) {
  await requireOwner();
  if (!back.startsWith("/admin/")) fail("Halaman tidak valid.");
  await guard(
    back,
    async () => {
      const db = await getDb();
      const settings = await getSettings();
      const { p, note } = await db.transaction(async (tx) => {
        const [p] = await tx
          .delete(schema.payments)
          .where(eq(schema.payments.id, paymentId))
          .returning();
        if (!p) fail("Pembayaran tidak ditemukan.");
        // Redeemed points that no longer pay for anything go back to the customer.
        if (p.method === "poin")
          await tx.delete(schema.pointLedger).where(
            and(eq(schema.pointLedger.kind, "tukar"), like(schema.pointLedger.note, `%· ${p.receiptToken.slice(0, 8)}`)),
          );
        const target = {
          bookingId: p.bookingId ?? undefined,
          voaId: p.voaId ?? undefined,
          studentVisaId: p.studentVisaId ?? undefined,
        };
        return { p, note: await stepBack(tx, target, settings) };
      });
      await audit("payment", paymentId, "delete", p, null);
      revalidatePath(back);
      revalidatePath("/admin", "layout");
      return `${back}?ok=${encodeURIComponent(`Pembayaran dihapus.${note}`)}`;
    },
  );
}

export async function markDeposited(formData: FormData) {
  await requireOwner();
  await guard("/admin/kas", async () => {
    const db = await getDb();
    const ids = formData.getAll("paymentIds").map(Number).filter(Boolean);
    if (ids.length === 0) fail("Centang penerimaan yang sudah disetor dulu.");
    const rows = await db
      .update(schema.payments)
      .set({ depositedAt: new Date() })
      .where(inArray(schema.payments.id, ids))
      .returning({
        id: schema.payments.id,
        amount: schema.payments.amount,
        currency: schema.payments.currency,
      });
    await audit("payment", null, "deposited", null, { payments: rows });
    revalidatePath("/admin/kas");
    return `/admin/kas?ok=${encodeURIComponent(`${rows.length} penerimaan ditandai sudah disetor.`)}`;
  });
}

export async function updateMemberSettings(formData: FormData) {
  await requireOwner();
  await guard(
    "/admin/lainnya",
    async () => {
      const num = (k: string) => Math.trunc(Number(str(formData, k)));
      const points = {
        idrPerPoint: num("idrPerPoint"),
        voaPerPax: num("voaPerPax"),
        referralBonus: num("referralBonus"),
        pointValueIdr: num("pointValueIdr"),
      };
      if (Object.values(points).some((v) => !Number.isFinite(v) || v < 0))
        fail("Angka poin harus 0 atau lebih.");
      if (points.idrPerPoint === 0) fail("Rupiah per poin tidak boleh 0.");
      const games = { enabled: formData.get("gamesEnabled") !== null, dailyMax: num("gamesDailyMax") };
      if (!Number.isFinite(games.dailyMax) || games.dailyMax < 0 || games.dailyMax > 100)
        fail("Poin main per hari harus antara 0 dan 100.");
      const bankAccounts = (str(formData, "bankAccounts") ?? "").slice(0, 1000);
      const cardRewards = [0, 1, 2, 3]
        .map((i) => ({ stamps: num(`rewardStamps${i}`), prize: (str(formData, `rewardPrize${i}`) ?? "").slice(0, 80) }))
        .filter((r) => r.prize);
      if (cardRewards.some((r) => !Number.isInteger(r.stamps) || r.stamps < 1 || r.stamps > 16))
        fail("Jumlah cap untuk hadiah harus 1 sampai 16.");
      if (new Set(cardRewards.map((r) => r.stamps)).size !== cardRewards.length)
        fail("Dua hadiah tidak boleh di jumlah cap yang sama.");
      cardRewards.sort((a, b) => a.stamps - b.stamps);
      const before = await getSettings();
      await saveSettings({ points, games, bankAccounts, cardRewards });
      await audit(
        "settings",
        null,
        "member",
        { points: before.points, games: before.games, bankAccounts: before.bankAccounts, cardRewards: before.cardRewards },
        { points, games, bankAccounts, cardRewards },
      );
      revalidatePath("/", "layout");
    },
    "Pengaturan member disimpan.",
  );
}

/** Offers on the landing page, agent commissions and social proof. */
export async function updateOfferSettings(formData: FormData) {
  await requireOwner();
  await guard(
    "/admin/lainnya",
    async () => {
      const num = (k: string) => {
        const n = parseAmount(formData.get(k));
        if (n == null || !Number.isFinite(n) || n < 0)
          fail("Angka harus 0 atau lebih.");
        return n;
      };
      const offers = {
        voidTicketIdr: num("voidTicketIdr"),
        studentVisaIdr: num("studentVisaIdr"),
      };
      if (offers.studentVisaIdr === 0)
        fail("Harga Visa Entry Student harus lebih dari 0.");
      const agent = {
        ticketOnewayIdr: num("ticketOnewayIdr"),
        ticketReturnIdr: num("ticketReturnIdr"),
        voaPerPaxUsd: num("voaPerPaxUsd"),
      };
      // One testimonial per line: "Nama | keterangan | isi testimoni"
      const testimonials = (str(formData, "testimonials") ?? "")
        .split("\n")
        .map((l) => l.split("|").map((s) => s.trim()))
        .filter((p) => p.length >= 3 && p[0] && p[2])
        .slice(0, 12)
        .map(([name, info, ...rest]) => ({
          name: name.slice(0, 60),
          info: info.slice(0, 80),
          text: rest.join(" | ").slice(0, 400),
        }));
      const proof = {
        travelersBefore: Math.trunc(num("travelersBefore")),
        testimonials,
      };
      const before = await getSettings();
      await saveSettings({ offers, agent, proof });
      await audit(
        "settings",
        null,
        "offers",
        { offers: before.offers, agent: before.agent, proof: before.proof },
        { offers, agent, proof },
      );
      revalidatePath("/", "layout");
    },
    "Penawaran, komisi agen & testimoni disimpan.",
  );
}

export async function updateRates(formData: FormData) {
  await requireOwner();
  await guard(
    "/admin/kas",
    async () => {
      const usd = parseAmount(formData.get("USD"));
      // Pounds are quoted the way they are exchanged: how many LE for Rp1 juta.
      const lePerJuta = parseAmount(formData.get("lePerJuta"));
      if (!usd || !lePerJuta || usd <= 0 || lePerJuta <= 0)
        fail("Kurs harus angka lebih dari 0.");
      const egp = 1_000_000 / lePerJuta;
      // Empty means "not filled in yet": VOA margins are then left out.
      const voaCostUsd = str(formData, "voaCostUsd") ? parseAmount(formData.get("voaCostUsd")) : null;
      if (str(formData, "voaCostUsd") && !(voaCostUsd != null && voaCostUsd > 0))
        fail("Modal VOA harus angka lebih dari 0, atau kosongkan.");
      // Filled in on each VOA order where our team does the pickup.
      const pickupAmount = (k: string) => {
        if (!str(formData, k)) return null;
        const n = parseAmount(formData.get(k));
        if (n == null || n < 0) fail("Biaya jemput harus angka 0 atau lebih, atau kosongkan.");
        return n;
      };
      const pickup = { feeIdr: pickupAmount("pickupFeeIdr"), transportIdr: pickupAmount("pickupTransportIdr") };
      const holders = (str(formData, "cashHolders") ?? "owner")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const before = await getSettings();
      const patch = {
        rates: { USD: usd, EGP: egp },
        voaCostUsd,
        pickup,
        cashHolders: holders.includes("owner")
          ? holders
          : ["owner", ...holders],
      };
      await saveSettings(patch);
      await audit(
        "settings",
        null,
        "rates",
        { rates: before.rates, voaCostUsd: before.voaCostUsd, pickup: before.pickup, cashHolders: before.cashHolders },
        patch,
      );
      // The default VOA cost (and the rate, for a partner paid in another currency) is what
      // partner charges are made of: bring every charge in line with the new figures.
      const after = await getSettings();
      const db = await getDb();
      const withPartner = await db
        .select({ id: schema.voaOrders.id })
        .from(schema.voaOrders)
        .where(isNotNull(schema.voaOrders.partnerId));
      for (const v of withPartner) await syncVoaCharge(db, v.id, after);
      revalidatePath("/admin/kas");
      revalidatePath("/admin/supplier");
      revalidatePath("/admin/supplier/[id]", "page");
    },
    "Kurs, modal VOA, biaya jemput & pemegang kas disimpan.",
  );
}
