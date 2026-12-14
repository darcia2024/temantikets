import { and, eq, inArray, like, or } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { getDb, schema, type Db } from "@/db";
import type {
  BookingStatus,
  FlightSegment,
  MandubStatus,
  VoaStatus,
} from "@/db/schema";
import { awardBookingCommission, awardVoaCommission } from "./agents";
import { codePrefix, newToken } from "./codes";
import { awardMission } from "./missions";
import { awardBookingPoints, awardVoaPoints } from "./points";
import { getSettings, voaTierFor } from "./settings";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Sample data so the owner can see every screen filled in.
 * Everything is marked: customers have source "demo", names end in "(contoh)",
 * WhatsApp numbers use the unassigned +62 899 9000 xxx range, missions end in "(contoh)".
 * clearDemo() removes all of it and nothing else.
 */
export const DEMO_SOURCE = "demo";
const DEMO_WA = "628999000";
const TAG = " (contoh)";

// Small deterministic random so the same demo comes out every time.
function rng(seed = 20261201) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const FIRST = [
  "Ahmad",
  "Siti",
  "Muhammad",
  "Nur",
  "Fatimah",
  "Rizki",
  "Aisyah",
  "Hasan",
  "Zahra",
  "Ilham",
  "Nabila",
  "Fauzan",
  "Khadijah",
  "Yusuf",
  "Salsabila",
  "Hafiz",
  "Annisa",
  "Ridwan",
  "Laila",
  "Farhan",
  "Maryam",
  "Arif",
  "Hana",
  "Umar",
  "Dina",
];
const LAST = [
  "Hidayat",
  "Rahman",
  "Fauzi",
  "Ramadhan",
  "Saputra",
  "Nurhaliza",
  "Maulana",
  "Syahputra",
  "Azzahra",
  "Kurniawan",
  "Firdaus",
  "Hakim",
  "Lubis",
  "Siregar",
  "Pratama",
];
const AIRLINES = [
  { name: "Saudia", code: "SV", hub: "JED" },
  { name: "EgyptAir", code: "MS", hub: null },
  { name: "Qatar Airways", code: "QR", hub: "DOH" },
  { name: "Emirates", code: "EK", hub: "DXB" },
  { name: "Etihad", code: "EY", hub: "AUH" },
  { name: "Turkish Airlines", code: "TK", hub: "IST" },
];

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");

/** Local "YYYY-MM-DDTHH:mm" for a time zone offset in hours (good enough for sample itineraries). */
function localStr(d: Date, offsetH: number) {
  const x = new Date(d.getTime() + offsetH * 3_600_000);
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}T${pad(x.getUTCHours())}:${pad(x.getUTCMinutes())}`;
}

const OFFSET: Record<string, number> = {
  CGK: 7,
  CAI: 2,
  JED: 3,
  DOH: 3,
  DXB: 4,
  AUH: 4,
  IST: 3,
};

function segmentsFor(
  route: string,
  departUtc: Date,
  airline: (typeof AIRLINES)[number],
  r: () => number,
): FlightSegment[] {
  const [from, to] = route.split("-");
  const num = () => `${airline.code} ${100 + Math.floor(r() * 800)}`;
  if (!airline.hub) {
    const arrive = new Date(departUtc.getTime() + 11.5 * 3_600_000);
    return [
      {
        flightNo: num(),
        from,
        to,
        depart: localStr(departUtc, OFFSET[from]),
        arrive: localStr(arrive, OFFSET[to]),
      },
    ];
  }
  const leg1 = from === "CGK" ? 9.5 : 3;
  const layover = 2.5 + Math.floor(r() * 4);
  const leg2 = from === "CGK" ? 3.5 : 9;
  const a1 = new Date(departUtc.getTime() + leg1 * 3_600_000);
  const d2 = new Date(a1.getTime() + layover * 3_600_000);
  const a2 = new Date(d2.getTime() + leg2 * 3_600_000);
  return [
    {
      flightNo: num(),
      from,
      to: airline.hub,
      depart: localStr(departUtc, OFFSET[from]),
      arrive: localStr(a1, OFFSET[airline.hub]),
    },
    {
      flightNo: num(),
      from: airline.hub,
      to,
      depart: localStr(d2, OFFSET[airline.hub]),
      arrive: localStr(a2, OFFSET[to]),
    },
  ];
}

export async function demoCount(): Promise<number> {
  const db = await getDb();
  const rows = await db
    .select({ id: schema.customers.id })
    .from(schema.customers)
    .where(eq(schema.customers.source, DEMO_SOURCE));
  return rows.length;
}

export async function seedDemo(): Promise<{
  customers: number;
  bookings: number;
  voas: number;
}> {
  if ((await demoCount()) > 0)
    throw new Error("Data contoh sudah ada. Hapus dulu kalau mau isi ulang.");
  const db = await getDb();
  const settings = await getSettings();
  const r = rng();
  const pick = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  const now = Date.now();
  let codeSeq = 0;
  // Trailing "D" marks demo codes: nextCode() ignores them, so real numbering is not pushed up.
  const code = (kind: "TIKET" | "VOA" | "REQ", at: Date) =>
    `${codePrefix(kind, at)}-${String(900 + ++codeSeq).padStart(3, "0")}D`;

  return db.transaction(async (tx: Tx) => {
    // --- Agents (3 active, 1 waiting) ---
    const agentRows = await tx
      .insert(schema.customers)
      .values(
        ["Ustadz Hanif", "Kak Rara", "Bang Fikri", "Mbak Wulan"].map(
          (n, i) => ({
            name: n + TAG,
            wa: `${DEMO_WA}${pad(90 + i)}0`,
            source: DEMO_SOURCE,
            agentStatus: (i < 3 ? "aktif" : "menunggu") as "aktif" | "menunggu",
            agentBank: `BSI 70000000${i} a.n. ${n}`,
            agentSince: i < 3 ? new Date(now - (150 - i * 30) * DAY) : null,
            referralCode: ["HANIF", "RARA", "FIKRI", "WULAN"][i] + "DM" + i,
            createdAt: new Date(now - (160 - i * 30) * DAY),
            notes:
              i === 3 ? "[Daftar agen] Domisili/kampus: Kairo, Al-Azhar" : null,
          }),
        ),
      )
      .returning();
    const activeAgents = agentRows.slice(0, 3);

    // --- Customers (25), some brought by agents ---
    const customers = [];
    for (let i = 0; i < 25; i++) {
      const name = `${FIRST[i]} ${pick(LAST)}`;
      const created = new Date(now - Math.floor(r() * 175 + 5) * DAY);
      const [c] = await tx
        .insert(schema.customers)
        .values({
          name: name + TAG,
          wa: `${DEMO_WA}${String(100 + i).padStart(3, "0")}`,
          source: DEMO_SOURCE,
          referredById:
            i % 3 === 0 ? activeAgents[i % activeAgents.length].id : null,
          createdAt: created,
        })
        .returning();
      const [p] = await tx
        .insert(schema.passengers)
        .values({
          customerId: c.id,
          fullName: name.toUpperCase(),
          passportNo: `X${9000000 + i}`,
          passportExpiry: "2030-06-30",
          isStudent: i % 2 === 0,
        })
        .returning();
      customers.push({ c, p, created });
    }

    // --- Ticket bookings (20) across statuses and months ---
    const plan: { status: BookingStatus; dayOffset: number }[] = [
      ...Array.from({ length: 8 }, (_, i) => ({
        status: "selesai" as BookingStatus,
        dayOffset: -170 + i * 20,
      })),
      { status: "berangkat", dayOffset: -2 },
      ...[1, 2, 3, 5, 6].map((d) => ({
        status: "issued" as BookingStatus,
        dayOffset: d,
      })),
      { status: "issued", dayOffset: 25 },
      { status: "dibayar", dayOffset: 12 },
      { status: "hold", dayOffset: 20 },
      { status: "hold", dayOffset: 30 },
      { status: "penawaran", dayOffset: 40 },
      { status: "batal", dayOffset: -60 },
    ];
    let bookingCount = 0;
    for (let i = 0; i < plan.length; i++) {
      const { status, dayOffset } = plan[i];
      const { c, p } = customers[i % customers.length];
      const airline = pick(AIRLINES);
      const route = i % 3 === 1 ? "CAI-CGK" : "CGK-CAI";
      const tripType = i % 4 === 0 ? "return" : "oneway";
      const departAt = new Date(
        now + dayOffset * DAY + ((i * 7) % 24) * 3_600_000,
      );
      const createdAt = new Date(
        Math.min(
          now - 3_600_000,
          departAt.getTime() - (14 + Math.floor(r() * 30)) * DAY,
        ),
      );
      const sell =
        Math.round((9_500_000 + r() * 6_500_000) / 50_000) *
        50_000 *
        (tripType === "return" ? 1.7 : 1);
      const cost =
        sell - Math.round((350_000 + r() * 650_000) / 10_000) * 10_000;
      const sold = ["dibayar", "issued", "berangkat", "selesai"].includes(
        status,
      );
      const [b] = await tx
        .insert(schema.bookings)
        .values({
          code: code("TIKET", createdAt),
          customerId: c.id,
          route,
          tripType,
          airline: airline.name,
          pnr:
            status === "penawaran"
              ? null
              : `D${String(10000 + i * 37).slice(-5)}`,
          departAt,
          timeLimitAt:
            status === "hold"
              ? new Date(now + (i === 17 ? 3 : 20) * 3_600_000)
              : null,
          status,
          currency: "IDR",
          costPrice: cost,
          sellPrice: sell,
          ticketNumbers:
            sold && status !== "dibayar"
              ? `065-24${String(1000000 + i).slice(-7)}`
              : null,
          segments:
            status === "penawaran"
              ? []
              : segmentsFor(route, departAt, airline, r),
          baggage: "2 x 23 kg + kabin 7 kg",
          cancelReason: status === "batal" ? "Jadwal kuliah berubah" : null,
          createdAt,
          updatedAt: createdAt,
        })
        .returning();
      await tx
        .insert(schema.bookingPassengers)
        .values({ bookingId: b.id, passengerId: p.id });
      bookingCount++;
      if (sold) {
        await tx.insert(schema.payments).values({
          bookingId: b.id,
          kind: "penuh",
          method: i % 5 === 0 ? "tunai" : "transfer",
          currency: i % 5 === 0 ? "EGP" : "IDR",
          amount: i % 5 === 0 ? Math.round(sell / settings.rates.EGP) : sell,
          receivedBy: "owner",
          receivedAt: new Date(createdAt.getTime() + 2 * DAY),
          depositedAt:
            i % 5 === 0 && dayOffset > 0
              ? null
              : new Date(createdAt.getTime() + 4 * DAY),
          receiptToken: newToken(),
          note: "Data contoh",
        });
        if (status !== "dibayar") {
          await awardBookingPoints(tx, b, settings);
          await awardBookingCommission(tx, b, settings);
        }
      }
    }

    // --- VOA orders (10) ---
    const voaPlan: {
      status: VoaStatus;
      day: number;
      pax: number;
      mandub?: MandubStatus;
    }[] = [
      { status: "selesai", day: -120, pax: 2, mandub: "keluar" },
      { status: "selesai", day: -80, pax: 4, mandub: "keluar" },
      { status: "selesai", day: -45, pax: 1, mandub: "keluar" },
      { status: "selesai", day: -20, pax: 3, mandub: "keluar" },
      { status: "lunas", day: 1, pax: 2 },
      { status: "otb_terbit", day: 3, pax: 5 },
      { status: "dp", day: 2, pax: 1 },
      { status: "dp", day: 6, pax: 3 },
      { status: "dokumen", day: 10, pax: 2 },
      { status: "konfirmasi", day: 15, pax: 7 },
    ];
    let voaCount = 0;
    for (let i = 0; i < voaPlan.length; i++) {
      const v0 = voaPlan[i];
      const { c } = customers[(i * 2 + 1) % customers.length];
      const arrivalAt = new Date(
        now + v0.day * DAY + (((i * 5) % 12) + 6) * 3_600_000,
      );
      const createdAt = new Date(
        Math.min(now - 3_600_000, arrivalAt.getTime() - 12 * DAY),
      );
      const rate = voaTierFor(settings.voaTiers, v0.pax)?.rateUsd ?? 230;
      const total = rate * v0.pax;
      const dpAt = [
        "dp",
        "otb_terbit",
        "lunas",
        "dijemput",
        "selesai",
      ].includes(v0.status)
        ? new Date(createdAt.getTime() + DAY)
        : null;
      const [v] = await tx
        .insert(schema.voaOrders)
        .values({
          code: code("VOA", createdAt),
          customerId: c.id,
          pax: v0.pax,
          rateUsd: rate,
          totalUsd: total,
          status: v0.status,
          arrivalAt,
          // Example carriers; Visa on Arrival is available for all airlines.
          airline: pick(["Etihad", "Emirates", "EgyptAir", "flyadeal"]),
          flightNo: `MS ${960 + i}`,
          terminal: "T2",
          docsPassport: v0.status !== "konfirmasi",
          docsTicket: v0.status !== "konfirmasi",
          dpAt,
          mandubStatus: v0.mandub ?? "belum",
          createdAt,
          updatedAt: createdAt,
        })
        .returning();
      voaCount++;
      if (dpAt) {
        await tx.insert(schema.payments).values({
          voaId: v.id,
          kind: "dp",
          method: "transfer",
          currency: "USD",
          amount: total / 2,
          receivedAt: dpAt,
          depositedAt: dpAt,
          receiptToken: newToken(),
          note: "Data contoh",
        });
      }
      if (["lunas", "dijemput", "selesai"].includes(v0.status)) {
        await tx.insert(schema.payments).values({
          voaId: v.id,
          kind: "pelunasan",
          method: "transfer",
          currency: "USD",
          amount: total / 2,
          receivedAt: new Date(createdAt.getTime() + 6 * DAY),
          depositedAt: new Date(createdAt.getTime() + 6 * DAY),
          receiptToken: newToken(),
          note: "Data contoh",
        });
        await awardVoaPoints(tx, v, settings);
        await awardVoaCommission(tx, v, settings);
      }
    }

    // Spread commissions over time like the real orders they came from.
    const demoAgentIds = activeAgents.map((a) => a.id);
    const ledger = await tx
      .select()
      .from(schema.agentLedger)
      .where(inArray(schema.agentLedger.agentId, demoAgentIds));
    for (const l of ledger) {
      const src = l.bookingId
        ? await tx.query.bookings.findFirst({
            where: eq(schema.bookings.id, l.bookingId),
          })
        : l.voaId
          ? await tx.query.voaOrders.findFirst({
              where: eq(schema.voaOrders.id, l.voaId),
            })
          : null;
      if (src)
        await tx
          .update(schema.agentLedger)
          .set({ createdAt: new Date(src.createdAt.getTime() + 3 * DAY) })
          .where(eq(schema.agentLedger.id, l.id));
    }
    // One payout already made.
    await tx.insert(schema.agentLedger).values({
      agentId: activeAgents[0].id,
      kind: "cair",
      currency: "IDR",
      amount: -200_000,
      note: "Pencairan komisi (contoh)",
    });

    // --- Website requests (4 new) ---
    for (let i = 0; i < 4; i++) {
      const at = new Date(now - i * 7 * 3_600_000);
      await tx.insert(schema.ticketRequests).values({
        code: code("REQ", at),
        name: `${pick(FIRST)} ${pick(LAST)}${TAG}`,
        wa: `${DEMO_WA}${String(300 + i)}`,
        route: i % 2 ? "CAI-CGK" : "CGK-CAI",
        departDate: new Date(now + (20 + i * 9) * DAY)
          .toISOString()
          .slice(0, 10),
        flexDays: 3,
        pax: 1 + (i % 3),
        priority: ["termurah", "bagasi", "tercepat", "termurah"][i],
        wantsVoa: i % 2 === 0,
        notes: "Data contoh",
        createdAt: at,
      });
    }

    // --- Two transfer receipts waiting to be checked ---
    const waiting = await tx
      .select()
      .from(schema.bookings)
      .where(
        and(
          inArray(
            schema.bookings.customerId,
            customers.map((x) => x.c.id),
          ),
          eq(schema.bookings.status, "hold"),
        ),
      );
    // 1x1 white PNG as the receipt image.
    const png = Buffer.from(
      "89504e470d0a1a0a0000000d4948445200000001000000010806000000" +
        "1f15c4890000000d4944415478da63fcffff3f0300050001ff5ee6c90000000049454e44ae426082",
      "hex",
    );
    for (const b of waiting) {
      const [f] = await tx
        .insert(schema.files)
        .values({
          kind: "bukti",
          bookingId: b.id,
          uploadedBy: "link",
          filename: "bukti-transfer-contoh.png",
          mime: "image/png",
          size: png.length,
          data: png,
          shareToken: newToken(),
        })
        .returning();
      await tx.insert(schema.paymentProofs).values({
        bookingId: b.id,
        fileId: f.id,
        currency: "IDR",
        amount: b.sellPrice ?? 1,
        payerName: "Ayah (contoh)",
        source: "link",
      });
    }

    // --- Missions ---
    const [m1] = await tx
      .insert(schema.agentMissions)
      .values({
        title: "Bawa 3 customer baru bulan ini" + TAG,
        description: "Customer sudah issued atau VOA lunas",
        points: 500,
      })
      .returning();
    await tx.insert(schema.agentMissions).values({
      title: "Rombongan VOA 5 orang" + TAG,
      description: "Satu order VOA minimal 5 orang",
      points: 1000,
    });
    await awardMission(tx, m1.id, activeAgents[0].id);

    return {
      customers: customers.length + agentRows.length,
      bookings: bookingCount,
      voas: voaCount,
    };
  });
}

/** Remove every sample record created by seedDemo(), and nothing else. */
export async function clearDemo(): Promise<number> {
  const db = await getDb();
  return db.transaction(async (tx: Tx) => {
    const demo = await tx
      .select({ id: schema.customers.id })
      .from(schema.customers)
      .where(eq(schema.customers.source, DEMO_SOURCE));
    const ids = demo.map((d) => d.id);
    const missions = await tx
      .select({ id: schema.agentMissions.id })
      .from(schema.agentMissions)
      .where(like(schema.agentMissions.title, `%${TAG}`));
    if (ids.length) {
      const bks = (
        await tx
          .select({ id: schema.bookings.id })
          .from(schema.bookings)
          .where(inArray(schema.bookings.customerId, ids))
      ).map((x) => x.id);
      const vos = (
        await tx
          .select({ id: schema.voaOrders.id })
          .from(schema.voaOrders)
          .where(inArray(schema.voaOrders.customerId, ids))
      ).map((x) => x.id);
      const byOrder = (bCol: AnyPgColumn, vCol: AnyPgColumn) =>
        or(
          bks.length ? inArray(bCol, bks) : undefined,
          vos.length ? inArray(vCol, vos) : undefined,
        );
      const svs = (
        await tx
          .select({ id: schema.studentVisas.id })
          .from(schema.studentVisas)
          .where(inArray(schema.studentVisas.customerId, ids))
      ).map((x) => x.id);
      if (svs.length) {
        // Files, proofs and updates go with the order; payments hold it back.
        await tx
          .delete(schema.payments)
          .where(inArray(schema.payments.studentVisaId, svs));
        await tx
          .delete(schema.studentVisas)
          .where(inArray(schema.studentVisas.id, svs));
      }
      if (bks.length || vos.length) {
        await tx
          .delete(schema.paymentProofs)
          .where(
            byOrder(schema.paymentProofs.bookingId, schema.paymentProofs.voaId),
          );
        await tx
          .delete(schema.files)
          .where(byOrder(schema.files.bookingId, schema.files.voaId));
        await tx
          .delete(schema.payments)
          .where(byOrder(schema.payments.bookingId, schema.payments.voaId));
        await tx
          .delete(schema.agentLedger)
          .where(
            byOrder(schema.agentLedger.bookingId, schema.agentLedger.voaId),
          );
        await tx
          .delete(schema.pointLedger)
          .where(
            byOrder(schema.pointLedger.bookingId, schema.pointLedger.voaId),
          );
      }
      if (bks.length) {
        await tx
          .delete(schema.bookingChanges)
          .where(inArray(schema.bookingChanges.bookingId, bks));
        await tx
          .delete(schema.supplierLedger)
          .where(inArray(schema.supplierLedger.bookingId, bks));
      }
      if (vos.length)
        await tx
          .delete(schema.voaOrders)
          .where(inArray(schema.voaOrders.id, vos));
      if (bks.length)
        await tx
          .delete(schema.bookings)
          .where(inArray(schema.bookings.id, bks));
      await tx
        .delete(schema.ticketRequests)
        .where(
          or(
            inArray(schema.ticketRequests.customerId, ids),
            like(schema.ticketRequests.wa, `${DEMO_WA}%`),
          ),
        );
      await tx
        .delete(schema.passengers)
        .where(inArray(schema.passengers.customerId, ids));
      // Detach real customers a demo agent may have been set on, then remove the demo people.
      await tx
        .update(schema.customers)
        .set({ referredById: null })
        .where(inArray(schema.customers.referredById, ids));
      await tx
        .delete(schema.customers)
        .where(inArray(schema.customers.id, ids));
    } else {
      await tx
        .delete(schema.ticketRequests)
        .where(like(schema.ticketRequests.wa, `${DEMO_WA}%`));
    }
    if (missions.length) {
      const mids = missions.map((m) => m.id);
      await tx
        .delete(schema.pointLedger)
        .where(inArray(schema.pointLedger.missionId, mids));
      await tx
        .delete(schema.agentMissions)
        .where(inArray(schema.agentMissions.id, mids));
    }
    return ids.length;
  });
}
