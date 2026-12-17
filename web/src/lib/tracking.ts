import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { fail } from "./action";
import { saveUploads } from "./files";

export type OrderKind = "tiket" | "voa" | "student";

/** Fixed messages, so member pages can show them by key (never free text from the URL). */
export const TRACKING_ERRORS = {
  tracking_order: "Order tidak ditemukan.",
  tracking_bukan: "Order ini bukan dari customer kamu.",
  tracking_langkah:
    "Langkah ini tidak bisa ditandai dari status order sekarang.",
  tracking_kosong: "Tulis kabarnya atau lampirkan foto.",
  tracking_berubah: "Status order baru saja berubah. Muat ulang halaman.",
} as const;
export type AgentStep = { from: string; to: string; label: string };

/**
 * Light steps an agent may mark on their own customer's order. Anything that touches
 * money or documents we issue (DP, lunas, issued, OK to Board) stays with the owner.
 */
export const AGENT_STEPS: Record<OrderKind, AgentStep[]> = {
  tiket: [
    { from: "issued", to: "berangkat", label: "Customer sudah berangkat" },
    { from: "berangkat", to: "selesai", label: "Perjalanan selesai" },
  ],
  voa: [
    {
      from: "konfirmasi",
      to: "dokumen",
      label: "Dokumen (paspor + tiket PP) sudah diterima",
    },
    { from: "dijemput", to: "selesai", label: "Sudah keluar bandara, selesai" },
  ],
  // Handled by the owner only: passport papers and payment.
  student: [],
};

export function agentStepsFor(kind: OrderKind, status: string): AgentStep[] {
  return AGENT_STEPS[kind].filter((s) => s.from === status);
}

/** The road an order travels, in words a customer or agent understands, for progress bars. */
const PROGRESS_STEPS: Record<
  OrderKind,
  { steps: string[]; at: Record<string, number>; stage: number[] }
> = {
  tiket: {
    steps: ["Dipesan", "Dibayar", "Issued", "Berangkat", "Selesai"],
    stage: [0, 1, 2, 2, 3],
    at: { penawaran: 0, hold: 0, dibayar: 1, issued: 2, perubahan: 2, berangkat: 3, selesai: 4 },
  },
  voa: {
    steps: ["Konfirmasi", "Dokumen", "Diproses", "OK to Board", "Lunas", "Dijemput", "Selesai"],
    stage: [0, 0, 1, 1, 2, 2, 3],
    at: { konfirmasi: 0, dokumen: 1, dp: 2, otb_terbit: 3, lunas: 4, dijemput: 5, selesai: 6 },
  },
  student: {
    steps: ["Cek berkas", "Berkas lengkap", "Dibayar", "Diproses", "Visa jadi", "Dikirim", "Selesai"],
    stage: [0, 0, 1, 1, 2, 2, 3],
    at: { konfirmasi: 0, berkas: 1, dibayar: 2, diproses: 3, visa_jadi: 4, dikirim: 5, selesai: 6 },
  },
};

export type OrderProgress = { steps: string[]; index: number; stage: ProgressStage };
export const PROGRESS_STAGES = ["Persiapan", "Diproses", "Siap jalan", "Selesai"] as const;
export type ProgressStage = (typeof PROGRESS_STAGES)[number];

/** Where an order is on its road, and which of four broad stages that is (for the pipeline chart). */
export function orderProgress(kind: OrderKind, status: string): OrderProgress {
  const p = PROGRESS_STEPS[kind];
  const index = p.at[status] ?? 0;
  return { steps: p.steps, index, stage: PROGRESS_STAGES[p.stage[index]] };
}

/** An agent may track an order only while active, and only for a customer they brought in. */
export function canAgentTrack(
  agent: { id: number; agentStatus: string | null },
  customer: { referredById: number | null },
): boolean {
  return agent.agentStatus === "aktif" && customer.referredById === agent.id;
}

export type UpdateAuthorInput =
  { type: "owner" } | { type: "agent"; agentId: number };

type OrderRow = {
  id: number;
  status: string;
  customerId: number;
};

async function loadOrder(
  kind: OrderKind,
  id: number,
): Promise<OrderRow | null> {
  const db = await getDb();
  if (kind === "tiket") {
    const b = await db.query.bookings.findFirst({
      where: eq(schema.bookings.id, id),
      columns: { id: true, status: true, customerId: true },
    });
    return b ?? null;
  }
  if (kind === "student") {
    const s = await db.query.studentVisas.findFirst({
      where: eq(schema.studentVisas.id, id),
      columns: { id: true, status: true, customerId: true },
    });
    return s ?? null;
  }
  const v = await db.query.voaOrders.findFirst({
    where: eq(schema.voaOrders.id, id),
    columns: { id: true, status: true, customerId: true },
  });
  return v ?? null;
}

/**
 * Adds a tracking update (note, optional photo, optional light step) to an order.
 * Checks that an agent author may touch this order. Returns the new status if a step was applied.
 */
export async function addOrderUpdate(input: {
  kind: OrderKind;
  orderId: number;
  author: UpdateAuthorInput;
  message: string | null;
  stepTo?: string | null;
  isPublic?: boolean;
  formData?: FormData;
  photoField?: string;
}): Promise<{ status: string; stepped: boolean }> {
  const db = await getDb();
  const order = await loadOrder(input.kind, input.orderId);
  if (!order) fail(TRACKING_ERRORS.tracking_order);

  if (input.author.type === "agent") {
    const agent = await db.query.customers.findFirst({
      where: eq(schema.customers.id, input.author.agentId),
    });
    const customer = await db.query.customers.findFirst({
      where: eq(schema.customers.id, order.customerId),
      columns: { referredById: true },
    });
    if (!agent || !customer || !canAgentTrack(agent, customer))
      fail(TRACKING_ERRORS.tracking_bukan);
  }

  // Owners move statuses with the admin buttons; the light steps here are for agents.
  const step = input.stepTo
    ? agentStepsFor(input.kind, order.status).find((s) => s.to === input.stepTo)
    : undefined;
  if (input.stepTo && !step) fail(TRACKING_ERRORS.tracking_langkah);

  const message = (input.message?.trim() || step?.label || "").slice(0, 1000);
  const hasPhoto =
    input.formData &&
    input.formData
      .getAll(input.photoField ?? "photo")
      .some((f) => f instanceof File && f.size > 0);
  if (!message && !hasPhoto) fail(TRACKING_ERRORS.tracking_kosong);

  const target =
    input.kind === "tiket"
      ? { bookingId: order.id }
      : input.kind === "student"
        ? { studentVisaId: order.id }
        : { voaId: order.id };
  const [fileId] = input.formData
    ? await saveUploads(
        input.formData,
        input.photoField ?? "photo",
        target,
        "lainnya",
        {
          uploadedBy: input.author.type === "agent" ? "member" : "owner",
          max: 1,
        },
      )
    : [];

  let stepped = false;
  await db.transaction(async (tx) => {
    if (step) {
      const now = new Date();
      // Guarded on the current status, so two clicks at once don't double-apply.
      const rows =
        input.kind === "tiket"
          ? await tx
              .update(schema.bookings)
              .set({ status: step.to as never, updatedAt: now })
              .where(
                and(
                  eq(schema.bookings.id, order.id),
                  eq(schema.bookings.status, step.from as never),
                ),
              )
              .returning({ id: schema.bookings.id })
          : await tx
              .update(schema.voaOrders)
              .set({
                status: step.to as never,
                updatedAt: now,
                ...(step.to === "dokumen"
                  ? { docsPassport: true, docsTicket: true }
                  : {}),
                ...(step.to === "selesai"
                  ? { mandubStatus: "keluar" as const }
                  : {}),
              })
              .where(
                and(
                  eq(schema.voaOrders.id, order.id),
                  eq(schema.voaOrders.status, step.from as never),
                ),
              )
              .returning({ id: schema.voaOrders.id });
      stepped = rows.length > 0;
      if (!stepped) fail(TRACKING_ERRORS.tracking_berubah);
    }
    await tx.insert(schema.orderUpdates).values({
      ...target,
      authorType: input.author.type,
      agentId: input.author.type === "agent" ? input.author.agentId : null,
      message: message || "Foto terlampir",
      fileId: fileId ?? null,
      statusFrom: step ? step.from : null,
      statusTo: step ? step.to : null,
      isPublic: input.isPublic ?? true,
    });
  });
  return { status: step && stepped ? step.to : order.status, stepped };
}

export type OrderUpdateView = {
  id: number;
  authorType: "owner" | "agent";
  agentName: string | null;
  message: string;
  statusTo: string | null;
  isPublic: boolean;
  createdAt: Date;
  file: { shareToken: string; mime: string; filename: string } | null;
};

/** Timeline for one order, newest first. */
export async function orderUpdates(
  kind: OrderKind,
  orderId: number,
  opts: { publicOnly?: boolean; oldestFirst?: boolean } = {},
): Promise<OrderUpdateView[]> {
  const db = await getDb();
  const u = schema.orderUpdates;
  const rows = await db
    .select({
      id: u.id,
      authorType: u.authorType,
      agentName: schema.customers.name,
      message: u.message,
      statusTo: u.statusTo,
      isPublic: u.isPublic,
      createdAt: u.createdAt,
      shareToken: schema.files.shareToken,
      mime: schema.files.mime,
      filename: schema.files.filename,
    })
    .from(u)
    .leftJoin(schema.customers, eq(schema.customers.id, u.agentId))
    .leftJoin(schema.files, eq(schema.files.id, u.fileId))
    .where(
      and(
        kind === "tiket"
          ? eq(u.bookingId, orderId)
          : kind === "student"
            ? eq(u.studentVisaId, orderId)
            : eq(u.voaId, orderId),
        opts.publicOnly ? eq(u.isPublic, true) : undefined,
      ),
    )
    .orderBy(
      opts.oldestFirst ? asc(u.createdAt) : desc(u.createdAt),
      desc(u.id),
    );
  return rows.map((r) => ({
    id: r.id,
    authorType: r.authorType,
    agentName: r.agentName,
    message: r.message,
    statusTo: r.statusTo,
    isPublic: r.isPublic,
    createdAt: r.createdAt,
    file: r.shareToken
      ? { shareToken: r.shareToken, mime: r.mime!, filename: r.filename! }
      : null,
  }));
}
