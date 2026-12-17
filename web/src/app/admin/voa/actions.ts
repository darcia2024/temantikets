"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { PAY_PLANS, VOA_STATUS, type PayPlan, type VoaStatus } from "@/db/schema";
import { audit, fail, guard } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { nextCode } from "@/lib/codes";
import { saveUploads } from "@/lib/files";
import { bool, int, str } from "@/lib/form";
import { parseSegments, segmentInstant } from "@/lib/itinerary";
import { fmtMoney, parseAmount } from "@/lib/money";
import { orderBalance } from "@/lib/payments";
import { awardVoaCommission } from "@/lib/agents";
import { awardVoaPoints } from "@/lib/points";
import type { MandubStatus } from "@/db/schema";
import { setMandub } from "@/lib/mandub";
import { getSettings, voaTierFor } from "@/lib/settings";
import {
  canChangePayPlan,
  isVoaAirline,
  VOA_AIRLINES,
  voaMeta,
  voaNext,
} from "@/lib/status";
import { localToUtc, TZ_CAIRO, utcToLocalInput } from "@/lib/time";
import { syncVoaPickup } from "@/lib/agent-missions";
import { syncVoaCharge } from "@/lib/suppliers";

/** Where the partner balance shows. */
function refreshPartner() {
  revalidatePath("/admin/supplier");
  revalidatePath("/admin/supplier/[id]", "page");
}
import { isVisaSubmissionTimely, visaSubmissionRule } from "@/lib/visa-policy";

async function voaFields(formData: FormData) {
  const pax = int(formData, "pax", 0);
  if (pax < 1 || pax > 200) fail("Jumlah orang harus 1-200.");
  const settings = await getSettings();
  const manual = parseAmount(formData.get("rateUsd"));
  if (manual != null && manual <= 0) fail("Tarif harus lebih dari 0.");
  // Manual rate wins (e.g. a negotiated group price); otherwise the tier table.
  const rateUsd =
    manual ?? voaTierFor(settings.voaTiers, pax)?.rateUsd ?? null;
  const segments = parseSegments(formData);
  const lastFlight = segments.at(-1);
  if (lastFlight && lastFlight.to !== "CAI")
    fail("Penerbangan ke Kairo: penerbangan terakhir harus tiba di CAI.");
  if (segments.slice(0, -1).some((s) => s.to === "CAI"))
    fail("Isi penerbangan ke Kairo saja, tanpa penerbangan pulang.");
  const rawArrival = str(formData, "arrivalAt");
  // The itinerary wins over the separate arrival field, so the two can never disagree.
  const arrivalAt = lastFlight
    ? segmentInstant(lastFlight.to, lastFlight.arrive)
    : localToUtc(rawArrival, TZ_CAIRO);
  if (rawArrival && !arrivalAt) fail("Format jadwal tiba tidak valid.");
  const airlineIn = str(formData, "airline");
  if (airlineIn && !isVoaAirline(airlineIn))
    fail("Isi nama maskapai yang valid.");
  // Store the canonical spelling ("egyptair" -> "EgyptAir").
  const airline =
    VOA_AIRLINES.find((a) => a.toLowerCase() === airlineIn?.toLowerCase()) ??
    airlineIn;
  return {
    pax,
    rateUsd,
    totalUsd: rateUsd != null ? rateUsd * pax : null,
    arrivalAt,
    airline,
    flightNo:
      lastFlight?.flightNo ?? str(formData, "flightNo")?.toUpperCase() ?? null,
    segments,
    terminal: str(formData, "terminal"),
    notes: str(formData, "notes"),
  };
}

function payPlanOf(formData: FormData): PayPlan {
  const plan = (str(formData, "payPlan") ?? "dp") as PayPlan;
  if (!PAY_PLANS.includes(plan)) fail("Cara bayar tidak valid.");
  return plan;
}

export async function createVoa(formData: FormData) {
  await requireOwner();
  const customerId = Number(str(formData, "customerId"));
  const back = `/admin/voa/baru${customerId ? `?customer=${customerId}` : ""}`;
  await guard(back, async () => {
    if (!customerId) fail("Pilih customer dulu.");
    const db = await getDb();
    const bookingId = Number(str(formData, "bookingId")) || null;
    const passengerIds = formData
      .getAll("passengerIds")
      .map(Number)
      .filter(Boolean);
    const fields = await voaFields(formData);
    const { noticeDays } = (await getSettings()).business;
    if (fields.arrivalAt && !isVisaSubmissionTimely(fields.arrivalAt, new Date(), noticeDays))
      fail(visaSubmissionRule(noticeDays));
    // With a single active VOA partner, new orders go to them.
    const partners = await db
      .select({ id: schema.suppliers.id })
      .from(schema.suppliers)
      .where(and(eq(schema.suppliers.kind, "partner"), eq(schema.suppliers.active, true)));
    const v = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(schema.voaOrders)
        .values({
          ...fields,
          payPlan: payPlanOf(formData),
          code: await nextCode(tx, "VOA"),
          customerId,
          bookingId,
          partnerId: partners.length === 1 ? partners[0].id : null,
        })
        .returning();
      if (passengerIds.length) {
        await tx
          .insert(schema.voaPassengers)
          .values(
            passengerIds.map((passengerId) => ({ voaId: row.id, passengerId })),
          );
      }
      return row;
    });
    await audit("voa", v.id, "create", null, v);
    revalidatePath("/admin/voa");
    return `/admin/voa/${v.id}`;
  });
}

export async function updateVoa(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/voa/${id}`;
  await guard(
    back,
    async () => {
      const db = await getDb();
      const before = await db.query.voaOrders.findFirst({
        where: eq(schema.voaOrders.id, id),
      });
      if (!before) fail("Order tidak ditemukan.");
      const fields = await voaFields(formData);
      // Only a new arrival date must meet the notice period; correcting the time on the same day is fine.
      const { noticeDays } = (await getSettings()).business;
      const cairoDay = (d: Date | null) =>
        utcToLocalInput(d, TZ_CAIRO).slice(0, 10);
      if (
        fields.arrivalAt &&
        cairoDay(fields.arrivalAt) !== cairoDay(before.arrivalAt) &&
        !isVisaSubmissionTimely(fields.arrivalAt, new Date(), noticeDays)
      )
        fail(visaSubmissionRule(noticeDays));
      const [after] = await db
        .update(schema.voaOrders)
        .set({
          ...fields,
          updatedAt: new Date(),
        })
        .where(eq(schema.voaOrders.id, id))
        .returning();
      await audit("voa", id, "update", before, after);
      if (after.pax !== before.pax) {
        await syncVoaCharge(db, id, await getSettings());
        refreshPartner();
      }
      revalidatePath(back);
    },
    "Detail order disimpan.",
  );
}

export async function setVoaDocs(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/voa/${id}`;
  await guard(back, async () => {
    const db = await getDb();
    const docsPassport = bool(formData, "docsPassport");
    const docsTicket = bool(formData, "docsTicket");
    const v = await db.query.voaOrders.findFirst({
      where: eq(schema.voaOrders.id, id),
    });
    if (!v) fail("Order tidak ditemukan.");
    const promote = v.status === "konfirmasi" && docsPassport && docsTicket;
    await db
      .update(schema.voaOrders)
      .set({
        docsPassport,
        docsTicket,
        status: promote ? "dokumen" : v.status,
        updatedAt: new Date(),
      })
      .where(eq(schema.voaOrders.id, id));
    await audit(
      "voa",
      id,
      "docs",
      { docsPassport: v.docsPassport, docsTicket: v.docsTicket },
      { docsPassport, docsTicket },
    );
    revalidatePath(back);
    return `${back}?ok=${encodeURIComponent(promote ? `Status jadi Dokumen lengkap, ${v.payPlan === "akhir" ? "siap diproses" : "siap tagih DP"}.` : "Checklist disimpan.")}`;
  });
}

/** Our own team picks the customer up in Cairo, or not. Its cost counts as part of the order cost. */
export async function setVoaPickup(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/voa/${id}`;
  await guard(back, async () => {
    const db = await getDb();
    const v = await db.query.voaOrders.findFirst({ where: eq(schema.voaOrders.id, id) });
    if (!v) fail("Order tidak ditemukan.");
    const team = str(formData, "to") === "tim";
    const amount = (k: string) => {
      const raw = str(formData, k);
      const n = raw ? parseAmount(raw) : null;
      if (team && (n == null || n < 0)) fail("Isi fee tim dan ongkos jemput, 0 kalau tidak ada.");
      return team ? n : null;
    };
    const agentRaw = Number(str(formData, "pickupAgentId")) || null;
    let pickupAgentId: number | null = null;
    if (team && agentRaw) {
      const agent = await db.query.customers.findFirst({ where: eq(schema.customers.id, agentRaw) });
      if (agent?.agentStatus !== "aktif") fail("Penjemput harus agen yang aktif.");
      pickupAgentId = agent.id;
    }
    const patch = {
      pickupTeam: team,
      pickupFeeIdr: amount("pickupFeeIdr"),
      pickupTransportIdr: amount("pickupTransportIdr"),
      pickupAgentId,
    };
    await db
      .update(schema.voaOrders)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(schema.voaOrders.id, id));
    await audit(
      "voa",
      id,
      "pickup",
      { pickupTeam: v.pickupTeam, pickupFeeIdr: v.pickupFeeIdr, pickupTransportIdr: v.pickupTransportIdr, pickupAgentId: v.pickupAgentId },
      patch,
    );
    const { newLevels } = await syncVoaPickup(id, (await getSettings()).agentMissions);
    if (v.pickupAgentId || pickupAgentId)
      await audit("customer", pickupAgentId ?? v.pickupAgentId, "agent:jemput", { voa: v.code, agentId: v.pickupAgentId }, { voa: v.code, agentId: pickupAgentId, newLevels });
    revalidatePath(back);
    revalidatePath("/admin/laba");
    revalidatePath("/admin/agen");
    return `${back}?ok=${encodeURIComponent(
      !team
        ? "Dicatat jemput tanpa tim."
        : pickupAgentId
          ? "Jemput pakai tim dicatat. Fee dan poin masuk ke agen penjemput, biayanya masuk modal order."
          : "Jemput pakai tim dicatat, biayanya masuk modal order.",
    )}`;
  });
}

/** This order's own cost per person, or back to the default in Kas when left empty. */
export async function setVoaCost(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/voa/${id}`;
  await guard(back, async () => {
    const db = await getDb();
    const v = await db.query.voaOrders.findFirst({ where: eq(schema.voaOrders.id, id) });
    if (!v) fail("Order tidak ditemukan.");
    const raw = str(formData, "costUsdPerPax");
    const cost = raw ? parseAmount(raw) : null;
    if (raw && (cost == null || cost <= 0)) fail("Modal per orang harus lebih dari 0.");
    await db
      .update(schema.voaOrders)
      .set({ costUsdPerPax: cost, updatedAt: new Date() })
      .where(eq(schema.voaOrders.id, id));
    await audit("voa", id, "cost", { costUsdPerPax: v.costUsdPerPax }, { costUsdPerPax: cost });
    await syncVoaCharge(db, id, await getSettings());
    refreshPartner();
    revalidatePath(back);
    revalidatePath("/admin/laba");
    revalidatePath("/admin/order");
    return `${back}?ok=${encodeURIComponent(cost == null ? "Modal order ini ikut modal bawaan di Kas." : "Modal order ini disimpan.")}`;
  });
}

/** Who processes this order's OK to Board. The cost is owed to them once work starts. */
export async function setVoaPartner(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/voa/${id}`;
  await guard(back, async () => {
    const db = await getDb();
    const v = await db.query.voaOrders.findFirst({ where: eq(schema.voaOrders.id, id) });
    if (!v) fail("Order tidak ditemukan.");
    const partnerId = Number(str(formData, "partnerId")) || null;
    if (partnerId) {
      const p = await db.query.suppliers.findFirst({ where: eq(schema.suppliers.id, partnerId) });
      if (!p || p.kind !== "partner") fail("Pilih partner VOA dari daftar.");
    }
    await db.update(schema.voaOrders).set({ partnerId, updatedAt: new Date() }).where(eq(schema.voaOrders.id, id));
    const note = await syncVoaCharge(db, id, await getSettings());
    await audit("voa", id, "partner", { partnerId: v.partnerId }, { partnerId });
    refreshPartner();
    revalidatePath(back);
    return `${back}?ok=${encodeURIComponent(note ?? (partnerId ? "Partner disimpan." : "Partner dikosongkan."))}`;
  });
}

/** Deposit first, or process first and pay everything after the OK to Board. */
export async function setVoaPayPlan(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/voa/${id}`;
  await guard(back, async () => {
    const db = await getDb();
    const payPlan = payPlanOf(formData);
    const v = await db.query.voaOrders.findFirst({
      where: eq(schema.voaOrders.id, id),
    });
    if (!v) fail("Order tidak ditemukan.");
    if (!canChangePayPlan(v, payPlan))
      fail("Cara bayar order ini sudah tidak bisa diganti.");
    await db
      .update(schema.voaOrders)
      .set({ payPlan, updatedAt: new Date() })
      .where(eq(schema.voaOrders.id, id));
    await audit("voa", id, "payPlan", { payPlan: v.payPlan }, { payPlan });
    revalidatePath(back);
    return `${back}?ok=${encodeURIComponent(payPlan === "akhir" ? "Order ini diproses dulu, bayarnya sekaligus setelah OTB terbit." : "Order ini pakai DP 50% dulu.")}`;
  });
}

export async function setVoaStatus(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/voa/${id}`;
  await guard(back, async () => {
    const db = await getDb();
    const to = str(formData, "to") as VoaStatus;
    if (!VOA_STATUS.includes(to)) fail("Status tidak valid.");
    const v = await db.query.voaOrders.findFirst({
      where: eq(schema.voaOrders.id, id),
    });
    if (!v) fail("Order tidak ditemukan.");
    if (!voaNext[v.status].includes(to))
      fail(
        `Tidak bisa pindah dari ${voaMeta(v).label} ke ${voaMeta({ ...v, status: to }).label}.`,
      );
    if (to === "dokumen" && !(v.docsPassport && v.docsTicket))
      fail("Centang paspor dan tiket PP di checklist dulu.");
    if (to === "otb_terbit") {
      const [f] = await db
        .select({ n: count() })
        .from(schema.files)
        .where(and(eq(schema.files.voaId, id), eq(schema.files.kind, "otb")));
      if (f.n === 0)
        fail("Upload file OK to Board dulu sebelum menandai terbit.");
    }
    const cancelReason = str(formData, "cancelReason");
    if (to === "batal" && !cancelReason) fail("Isi alasan batal dulu.");
    const now = new Date();
    const settings = await getSettings();
    const bal = await orderBalance({ voaId: id }, settings);
    // Orders that are paid at the end may have no money to keep.
    const keepsMoney = v.payPlan === "akhir" ? bal.paid > 0 : v.dpAt;
    if (to === "lunas") {
      if (bal.due)
        fail(`Belum lunas. Catat pembayaran ${fmtMoney(bal.due, bal.currency)} dulu di bagian Pembayaran.`);
    }
    const [after] = await db
      .update(schema.voaOrders)
      .set({
        status: to,
        dpAt: to === "dp" ? (v.dpAt ?? now) : v.dpAt,
        otbIssuedAt: to === "otb_terbit" ? now : v.otbIssuedAt,
        mandubStatus:
          to === "dijemput" && v.mandubStatus === "belum"
            ? "menunggu_gate"
            : to === "selesai"
              ? "keluar"
              : v.mandubStatus,
        cancelReason:
          to === "batal"
            ? keepsMoney
              ? `${cancelReason} (${v.payPlan === "akhir" ? "uang masuk" : "DP"} jadi cancellation fee)`
              : cancelReason
            : v.cancelReason,
        updatedAt: now,
      })
      .where(eq(schema.voaOrders.id, id))
      .returning();
    if (to === "lunas")
      await db.transaction(async (tx) => {
        await awardVoaPoints(tx, after, settings);
        await awardVoaCommission(tx, after, settings);
      });
    if ((to === "batal") !== (v.status === "batal") && v.pickupAgentId)
      await syncVoaPickup(id, settings.agentMissions);
    const costNote = await syncVoaCharge(db, id, settings);
    refreshPartner();
    await audit(
      "voa",
      id,
      `status:${v.status}->${to}`,
      { status: v.status },
      { status: after.status, cancelReason: after.cancelReason },
    );
    revalidatePath(back);
    revalidatePath("/admin");
    return `${back}?ok=${encodeURIComponent(`Status jadi ${voaMeta(after).label}.${costNote ? ` ${costNote}` : ""}`)}`;
  });
}

export async function deleteVoa(id: number) {
  await requireOwner();
  await guard(`/admin/voa/${id}`, async () => {
    const db = await getDb();
    const v = await db.query.voaOrders.findFirst({
      where: eq(schema.voaOrders.id, id),
    });
    if (!v) fail("Order tidak ditemukan.");
    if (!["konfirmasi", "batal"].includes(v.status))
      fail("Hanya order berstatus Konfirmasi atau Batal yang bisa dihapus.");
    const [p] = await db
      .select({ n: count() })
      .from(schema.payments)
      .where(eq(schema.payments.voaId, id));
    if (p.n > 0)
      fail(
        "Order ini punya catatan pembayaran, jadi tidak dihapus. Biarkan berstatus Batal.",
      );
    await db.delete(schema.voaOrders).where(eq(schema.voaOrders.id, id));
    await audit("voa", id, "delete", v, null);
    revalidatePath("/admin/voa");
    return `/admin/voa?ok=${encodeURIComponent(`Order ${v.code} dihapus.`)}`;
  });
}

export async function uploadVoaFiles(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/voa/${id}`;
  await guard(back, async () => {
    const k = str(formData, "kind");
    const kind =
      k === "otb" || k === "boarding" || k === "bukti" ? k : "lainnya";
    const n = (await saveUploads(formData, "files", { voaId: id }, kind))
      .length;
    if (n === 0) fail("Pilih file dulu.");
    await audit("voa", id, `upload:${kind}`, null, { files: n });
    revalidatePath(back);
    return `${back}?ok=${encodeURIComponent(`${n} file diupload.`)}`;
  });
}

export async function setVoaPassengers(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/voa/${id}`;
  await guard(
    back,
    async () => {
      const db = await getDb();
      const v = await db.query.voaOrders.findFirst({
        columns: { customerId: true },
        where: eq(schema.voaOrders.id, id),
      });
      if (!v) fail("Order tidak ditemukan.");
      const own = await db
        .select({ id: schema.passengers.id })
        .from(schema.passengers)
        .where(eq(schema.passengers.customerId, v!.customerId));
      const ticked = new Set(formData.getAll("passengerIds").map(Number));
      // Uploading someone's passport on this order also makes them an applicant.
      let uploaded = 0;
      for (const p of own) {
        const n = (
          await saveUploads(
            formData,
            `paspor_${p.id}`,
            { passengerId: p.id },
            "paspor",
          )
        ).length;
        if (n) ticked.add(p.id);
        uploaded += n;
      }
      const ids = own.map((p) => p.id).filter((pid) => ticked.has(pid));
      await db.transaction(async (tx) => {
        await tx
          .delete(schema.voaPassengers)
          .where(eq(schema.voaPassengers.voaId, id));
        if (ids.length)
          await tx
            .insert(schema.voaPassengers)
            .values(ids.map((passengerId) => ({ voaId: id, passengerId })));
      });
      await audit("voa", id, "passengers", null, {
        passengerIds: ids,
        passportFiles: uploaded,
      });
      revalidatePath(back);
      revalidatePath("/admin/voa");
    },
    "Pemohon disimpan.",
  );
}

/** The owner can fill in what the Mandub reports by chat, without opening the board. */
export async function setVoaMandub(id: number, formData: FormData) {
  await requireOwner();
  const back = `/admin/voa/${id}`;
  await guard(
    back,
    async () => {
      const v = await setMandub(
        id,
        str(formData, "mandubStatus") as MandubStatus,
        str(formData, "mandubNote")?.slice(0, 500) ?? null,
        "owner",
      );
      revalidatePath(back);
      revalidatePath("/admin/voa");
      revalidatePath(`/lacak/${v.code}`);
    },
    "Status Mandub disimpan.",
  );
}
