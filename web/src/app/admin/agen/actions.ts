"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { audit, fail, guard } from "@/lib/action";
import { agentBalance } from "@/lib/agents";
import { requireOwner } from "@/lib/auth";
import { str } from "@/lib/form";
import { createLoginLink, ensureReferralCode } from "@/lib/member";
import { awardMission } from "@/lib/missions";
import { parseAmount } from "@/lib/money";
import { appUrl, waLink } from "@/lib/wa";

const BACK = "/admin/agen";

async function findCustomer(id: number) {
  const db = await getDb();
  const c = await db.query.customers.findFirst({
    where: eq(schema.customers.id, id),
  });
  if (!c) fail("Customer tidak ditemukan.");
  return c;
}

/** Approve an agent and open WhatsApp with their share link and a login link. */
export async function approveAgent(customerId: number) {
  await requireOwner();
  await guard(BACK, async () => {
    const db = await getDb();
    const c = await findCustomer(customerId);
    const code = await ensureReferralCode(c);
    await db
      .update(schema.customers)
      .set({ agentStatus: "aktif", agentSince: c.agentSince ?? new Date() })
      .where(eq(schema.customers.id, c.id));
    await audit(
      "customer",
      c.id,
      "agent:aktif",
      { agentStatus: c.agentStatus },
      { agentStatus: "aktif" },
    );
    revalidatePath(BACK);
    const login = await createLoginLink(c.id);
    return waLink(
      c.wa,
      `Assalamualaikum ${c.name}, selamat! Kamu sudah jadi agen Temantiket.\n\n` +
        `Link untuk dibagikan ke calon customer:\n${appUrl(`/?ref=${code}`)}\n` +
        `Kode agen: ${code}\n\n` +
        `Setiap customer yang pesan lewat link/kodemu, kamu dapat komisi. Saldo dan riwayat komisi ada di akunmu:\n${login}\n` +
        `(link masuk berlaku 7 hari, jangan diteruskan ya)\n\nSalam,\nTemantiket`,
    );
  });
}

export async function setAgentStatus(customerId: number, formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const db = await getDb();
      const c = await findCustomer(customerId);
      const to = str(formData, "to");
      // "tolak" clears a pending application; "nonaktif" stops future commissions but keeps the history.
      const agentStatus =
        to === "nonaktif"
          ? "nonaktif"
          : to === "tolak"
            ? null
            : fail("Status tidak valid.");
      await db
        .update(schema.customers)
        .set({ agentStatus })
        .where(eq(schema.customers.id, c.id));
      await audit(
        "customer",
        c.id,
        `agent:${to}`,
        { agentStatus: c.agentStatus },
        { agentStatus },
      );
      revalidatePath(BACK);
    },
    "Status agen disimpan.",
  );
}

/** Record a payout (money sent to the agent) or a manual correction. */
export async function recordAgentPayout(
  customerId: number,
  formData: FormData,
) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const db = await getDb();
      const c = await findCustomer(customerId);
      const currency = str(formData, "currency") === "USD" ? "USD" : "IDR";
      const amount = parseAmount(formData.get("amount"));
      if (!amount || amount <= 0) fail("Isi nominal yang dicairkan.");
      const typed = str(formData, "kind");
      const kind = typed === "koreksi" || typed === "kurang" ? "koreksi" : "cair";
      const balance = (await agentBalance(c.id))[currency];
      if (kind === "cair" && amount > balance)
        fail(
          `Saldo ${currency} agen ini hanya ${balance.toLocaleString("id-ID")}.`,
        );
      const [row] = await db
        .insert(schema.agentLedger)
        .values({
          agentId: c.id,
          kind,
          currency,
          amount: typed === "koreksi" ? amount : -amount,
          note:
            str(formData, "note")?.slice(0, 200) ??
            (kind === "cair" ? "Pencairan komisi" : "Koreksi"),
        })
        .returning();
      await audit("agent_ledger", row.id, kind, null, row);
      revalidatePath(BACK);
    },
    "Tercatat.",
  );
}

// ---------- Missions ----------

function missionFields(formData: FormData) {
  const title = str(formData, "title")?.slice(0, 80);
  if (!title) fail("Isi judul misi.");
  const points = Math.trunc(Number(str(formData, "points")));
  if (!Number.isFinite(points) || points <= 0 || points > 100_000)
    fail("Poin harus angka 1 - 100.000.");
  const endsOn = str(formData, "endsOn");
  if (endsOn && !/^\d{4}-\d{2}-\d{2}$/.test(endsOn))
    fail("Format tanggal tidak valid.");
  return {
    title,
    points,
    description: str(formData, "description")?.slice(0, 300) ?? null,
    endsOn: endsOn ?? null,
  };
}

export async function createMission(formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const db = await getDb();
      const [m] = await db
        .insert(schema.agentMissions)
        .values(missionFields(formData))
        .returning();
      await audit("agent_mission", m.id, "create", null, m);
      revalidatePath(BACK);
      revalidatePath("/akun/agen");
    },
    "Misi dibuat.",
  );
}

/** Points already handed out keep their old amount. */
export async function updateMission(missionId: number, formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const db = await getDb();
      const before = await db.query.agentMissions.findFirst({
        where: eq(schema.agentMissions.id, missionId),
      });
      if (!before) fail("Misi tidak ditemukan.");
      const [after] = await db
        .update(schema.agentMissions)
        .set(missionFields(formData))
        .where(eq(schema.agentMissions.id, missionId))
        .returning();
      await audit("agent_mission", missionId, "update", before, after);
      revalidatePath(BACK);
      revalidatePath("/akun/agen");
    },
    "Misi disimpan.",
  );
}

/** One tap: give this agent the mission's points (only once per mission). */
export async function giveMissionPoints(missionId: number, agentId: number) {
  await requireOwner();
  await guard(BACK, async () => {
    const db = await getDb();
    const agent = await findCustomer(agentId);
    if (agent.agentStatus !== "aktif") fail("Agen ini tidak aktif.");
    const added = await awardMission(db, missionId, agentId);
    if (added)
      await audit("agent_mission", missionId, "award", null, { agentId });
    revalidatePath(BACK);
    revalidatePath("/akun/agen");
    return `${BACK}?ok=${encodeURIComponent(added ? `Poin misi diberikan ke ${agent.name}.` : `${agent.name} sudah dapat poin misi ini.`)}#misi`;
  });
}

/** One tap: give every active agent the mission's points. */
export async function giveMissionPointsToAll(missionId: number) {
  await requireOwner();
  await guard(BACK, async () => {
    const db = await getDb();
    const agents = await db
      .select({ id: schema.customers.id })
      .from(schema.customers)
      .where(eq(schema.customers.agentStatus, "aktif"));
    let n = 0;
    await db.transaction(async (tx) => {
      for (const a of agents) if (await awardMission(tx, missionId, a.id)) n++;
    });
    await audit("agent_mission", missionId, "award_all", null, { agents: n });
    revalidatePath(BACK);
    revalidatePath("/akun/agen");
    return `${BACK}?ok=${encodeURIComponent(`Poin misi diberikan ke ${n} agen.`)}#misi`;
  });
}

export async function toggleMission(missionId: number) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const db = await getDb();
      const m = await db.query.agentMissions.findFirst({
        where: eq(schema.agentMissions.id, missionId),
      });
      if (!m) fail("Misi tidak ditemukan.");
      await db
        .update(schema.agentMissions)
        .set({ active: !m.active })
        .where(eq(schema.agentMissions.id, missionId));
      await audit(
        "agent_mission",
        missionId,
        m.active ? "off" : "on",
        { active: m.active },
        { active: !m.active },
      );
      revalidatePath(BACK);
      revalidatePath("/akun/agen");
    },
    "Status misi diubah.",
  );
}
