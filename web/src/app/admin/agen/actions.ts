"use server";

import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { audit, fail, guard, withParam } from "@/lib/action";
import { agentBalance } from "@/lib/agents";
import { requireOwner } from "@/lib/auth";
import { bool, str } from "@/lib/form";
import { AGENT_MISSION_SERVICES, type AgentMissionService } from "@/db/schema";
import { saveUploads } from "@/lib/files";
import { deleteAgentEntry, deletePickupPoints, recordPickup } from "@/lib/agent-missions";
import { getSettings, saveSettings } from "@/lib/settings";
import { createLoginLink, ensureReferralCode } from "@/lib/member";
import { awardMission } from "@/lib/missions";
import { parseAmount } from "@/lib/money";
import { normalizeWa } from "@/lib/phone";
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

/** Make a customer an active agent; returns the WhatsApp welcome link. */
async function activateAgent(c: typeof schema.customers.$inferSelect) {
  const db = await getDb();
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
      `Setiap customer yang pesan lewat link/kodemu, kamu dapat komisi. Tiap hari ada misi sebar poster, poinnya bikin kamu naik level dan dapat bonus.\n\n` +
      `Masuk ke akunmu lewat link ini, lalu buat PIN 6 angka:\n${login}\n` +
      `(link masuk sekali pakai, berlaku 7 hari, jangan diteruskan ya)\n` +
      `Berikutnya cukup masuk di ${appUrl("/akun/masuk")} pakai nomor WA ini dan PIN kamu.\n\nSalam,\nTemantiket`,
  );
}

/** Approve an agent and open WhatsApp with their share link and a login link. */
export async function approveAgent(customerId: number) {
  await requireOwner();
  await guard(BACK, async () => activateAgent(await findCustomer(customerId)));
}

/** Owner adds an agent directly: by WA number, new or existing customer. */
export async function addAgent(formData: FormData) {
  await requireOwner();
  await guard(BACK, async () => {
    const name = str(formData, "name")?.slice(0, 120);
    const wa = normalizeWa(str(formData, "wa"));
    const bank = str(formData, "bank")?.slice(0, 200) ?? null;
    if (!wa) fail("Nomor WA belum diisi atau formatnya salah.");
    const db = await getDb();
    let c = await db.query.customers.findFirst({
      where: eq(schema.customers.wa, wa),
    });
    if (c?.agentStatus === "aktif") fail(`${c.name} sudah jadi agen.`);
    if (c) {
      if (bank && bank !== c.agentBank) {
        [c] = await db
          .update(schema.customers)
          .set({ agentBank: bank })
          .where(eq(schema.customers.id, c.id))
          .returning();
      }
    } else {
      if (!name) fail("Nama agen belum diisi.");
      [c] = await db
        .insert(schema.customers)
        .values({ name, wa, source: "agen", agentBank: bank })
        .returning();
      await audit("customer", c.id, "create", null, { name, wa, source: "agen" });
    }
    return activateAgent(c);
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

// ---------- Daily poster missions ----------

/** Upload (or replace) a service's poster and its caption. */
export async function savePoster(service: AgentMissionService, formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      if (!AGENT_MISSION_SERVICES.includes(service)) fail("Misi tidak dikenal.");
      const db = await getDb();
      const rules = (await getSettings()).agentMissions;
      const before = rules.posters[service];
      const caption = str(formData, "caption")?.slice(0, 500) ?? before.caption;
      let token = before.token;
      const [fileId] = await saveUploads(formData, "poster", {}, "poster", { max: 1 });
      if (fileId) {
        const f = await db.query.files.findFirst({ where: eq(schema.files.id, fileId) });
        if (!f?.mime.startsWith("image/")) {
          await db.delete(schema.files).where(eq(schema.files.id, fileId));
          fail("Poster harus berupa foto (JPG, PNG, atau WEBP).");
        }
        token = f.shareToken;
        // The old poster is no longer shown anywhere.
        if (before.token)
          await db
            .delete(schema.files)
            .where(and(eq(schema.files.shareToken, before.token), eq(schema.files.kind, "poster")));
      }
      const after = { token, caption };
      await saveSettings({ agentMissions: { ...rules, posters: { ...rules.posters, [service]: after } } });
      await audit("settings", null, `poster:${service}`, before, after);
      revalidatePath(BACK);
      revalidatePath("/akun/agen");
    },
    "Poster disimpan.",
  );
}

/** Points per mission, points per level and the bonus for each level. */
export async function saveMissionRules(formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const rules = (await getSettings()).agentMissions;
      const pointsPerMission = Math.trunc(Number(str(formData, "pointsPerMission")));
      const pointsPerLevel = Math.trunc(Number(str(formData, "pointsPerLevel")));
      if (!(pointsPerMission >= 1 && pointsPerMission <= 1000)) fail("Poin per misi harus 1 - 1.000.");
      if (!(pointsPerLevel >= 1 && pointsPerLevel <= 100_000)) fail("Poin per level harus 1 - 100.000.");
      const levelRewardsIdr = formData
        .getAll("reward")
        .map((v) => parseAmount(v))
        .filter((n): n is number => n != null && n > 0);
      if (!levelRewardsIdr.length) fail("Isi minimal satu hadiah level.");
      const pickupFeeIdr = parseAmount(formData.get("pickupFeeIdr")) ?? 0;
      const pickupPoints = Math.trunc(Number(str(formData, "pickupPoints") ?? 0));
      if (pickupFeeIdr < 0 || !(pickupPoints >= 0 && pickupPoints <= 1000)) fail("Fee atau poin jemput tidak valid.");
      const after = {
        ...rules,
        enabled: bool(formData, "enabled"),
        pointsPerMission,
        pointsPerLevel,
        levelRewardsIdr,
        pickupFeeIdr,
        pickupPoints,
      };
      await saveSettings({ agentMissions: after });
      await audit("settings", null, "agent_missions", rules, after);
      revalidatePath(BACK);
      revalidatePath("/akun/agen");
    },
    "Aturan misi disimpan.",
  );
}
/** Record one airport pickup by an agent: fee into their commission balance, plus level points. */
export async function recordAgentPickup(agentId: number, formData: FormData) {
  await requireOwner();
  await guard(
    BACK,
    async () => {
      const c = await findCustomer(agentId);
      if (c.agentStatus !== "aktif") fail("Agen ini tidak aktif.");
      const day = str(formData, "day");
      if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) fail("Isi tanggal jemput.");
      const feeIdr = parseAmount(formData.get("fee")) ?? 0;
      const points = Math.trunc(Number(str(formData, "points") ?? 0));
      if (feeIdr < 0 || !(points >= 0 && points <= 1000)) fail("Fee atau poin tidak valid.");
      if (feeIdr === 0 && points === 0) fail("Isi fee atau poin.");
      const note = str(formData, "note")?.slice(0, 120) ?? null;
      const rules = (await getSettings()).agentMissions;
      const { newLevels } = await recordPickup(agentId, { day, feeIdr, points, note }, rules);
      await audit("customer", agentId, "agent:jemput", null, { day, feeIdr, points, note, newLevels });
      revalidatePath(BACK);
      revalidatePath("/akun/agen");
    },
    "Jemput tercatat: fee masuk saldo komisi, poin masuk level.",
  );
}
const dropped = (levels: number[]) =>
  levels.length ? ` Bonus Level ${levels.join(", ")} ditarik karena poinnya tidak cukup lagi.` : "";

/** Delete a payout, correction or hand-recorded pickup that was entered by mistake. */
export async function deleteAgentLedger(agentId: number, ledgerId: number) {
  await requireOwner();
  await guard(BACK, async () => {
    const rules = (await getSettings()).agentMissions;
    const res = await deleteAgentEntry(agentId, ledgerId, rules);
    if (!res) fail("Catatan ini tidak bisa dihapus. Komisi, bonus level, dan jemput dari order ikut ordernya.");
    await audit("customer", agentId, "agent:hapus_catatan", res.entry, { droppedLevels: res.droppedLevels });
    revalidatePath(BACK);
    revalidatePath("/akun/agen");
    revalidatePath("/admin");
    return withParam(BACK, "ok", `Catatan dihapus, saldo agen ikut kembali.${dropped(res.droppedLevels)}`);
  });
}

/** Delete pickup points recorded by hand without a fee. */
export async function deleteAgentPickupPoints(agentId: number, checkId: number) {
  await requireOwner();
  await guard(BACK, async () => {
    const rules = (await getSettings()).agentMissions;
    const res = await deletePickupPoints(agentId, checkId, rules);
    if (!res) fail("Poin ini tidak bisa dihapus.");
    await audit("customer", agentId, "agent:hapus_poin_jemput", res.check, { droppedLevels: res.droppedLevels });
    revalidatePath(BACK);
    revalidatePath("/akun/agen");
    return withParam(BACK, "ok", `Poin jemput dihapus.${dropped(res.droppedLevels)}`);
  });
}