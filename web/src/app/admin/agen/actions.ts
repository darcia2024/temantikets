"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { audit, fail, guard } from "@/lib/action";
import { agentBalance } from "@/lib/agents";
import { requireOwner } from "@/lib/auth";
import { str } from "@/lib/form";
import { createLoginLink, ensureReferralCode } from "@/lib/member";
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
      const kind = str(formData, "kind") === "koreksi" ? "koreksi" : "cair";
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
          amount: kind === "cair" ? -amount : amount,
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
