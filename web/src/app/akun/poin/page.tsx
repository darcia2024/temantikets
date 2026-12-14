import { and, count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Panel, SectionHeading } from "@/components/public-shell";
import { btn, Empty } from "@/components/ui";
import { ensureReferralCode, requireMember } from "@/lib/member";
import { fmtMoney } from "@/lib/money";
import { pointBalance, pointHistory, pointKindLabel } from "@/lib/points";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/time";
import { appUrl } from "@/lib/wa";

export const metadata = { title: "Poin & ajak teman" };

export default async function PoinPage() {
  const me = await requireMember();
  const db = await getDb();
  const settings = await getSettings();
  const rules = settings.points;
  const [balance, history, code, friends] = await Promise.all([
    pointBalance(me.id),
    pointHistory(me.id),
    ensureReferralCode(me),
    db
      .select({ n: count() })
      .from(schema.customers)
      .where(eq(schema.customers.referredById, me.id)),
  ]);
  const [paid] = await db
    .select({ n: count() })
    .from(schema.pointLedger)
    .where(
      and(
        eq(schema.pointLedger.customerId, me.id),
        eq(schema.pointLedger.kind, "referral"),
      ),
    );
  const link = appUrl(`/request?ref=${code}`);
  const share = `https://wa.me/?text=${encodeURIComponent(
    `Pesan tiket Jakarta - Kairo & Visa Munakhabat Mesir di Temantiket. Pakai kode ajakan ${code} ya: ${link}`,
  )}`;

  return (
    <>
      <h1 className="text-xl font-bold tracking-[-0.022em] sm:text-3xl">
        Poin
      </h1>
      <Panel className="mt-2 text-center text-navy sm:mt-4">
        <p className="text-sm text-ink/75">Poin kamu</p>
        <p className="text-4xl font-bold leading-tight tracking-[-0.022em] sm:text-6xl">
          {balance.toLocaleString("id-ID")}
        </p>
        <p className="text-sm text-ink/75">
          setara {fmtMoney(balance * rules.pointValueIdr, "IDR")} potongan
        </p>
        <p className="mt-2 text-xs text-ink/65">
          Tukarkan saat pesan berikutnya: bilang saja di WhatsApp mau pakai
          poin.
        </p>
      </Panel>

      <SectionHeading>Ajak teman</SectionHeading>
      <Panel className="space-y-3">
        <p className="text-sm text-ink/80">
          Teman yang pesan pakai kodemu: kamu dapat{" "}
          <span className="font-semibold">{rules.referralBonus} poin</span> (
          {fmtMoney(rules.referralBonus * rules.pointValueIdr, "IDR")}) setelah
          order pertamanya jadi.
        </p>
        <div className="rounded-2xl bg-brand-100 p-3 text-center sm:p-4">
          <p className="text-xs text-ink/65">Kode ajakan kamu</p>
          <p className="text-2xl font-bold tracking-wide tabular-nums text-brand-700">
            {code}
          </p>
        </div>
        <a
          href={share}
          target="_blank"
          rel="noopener noreferrer"
          className={`${btn.wa} w-full`}
        >
          Bagikan lewat WhatsApp
        </a>
        <p className="text-xs text-ink/65">
          {friends[0].n} teman pakai kodemu · {paid.n} sudah order
        </p>
      </Panel>

      <SectionHeading>Cara dapat poin</SectionHeading>
      <Panel className="space-y-1 text-sm text-ink/80">
        <p>
          • Tiket pesawat: poin dihitung dari nilai pesanan, masuk saat tiket
          issued.
        </p>
        <p>
          • Visa Munakhabat Mesir: {rules.voaPerPax} poin per orang, masuk saat
          lunas.
        </p>
        <p>• Ajak teman: {rules.referralBonus} poin per teman.</p>
        <p>• 1 poin = {fmtMoney(rules.pointValueIdr, "IDR")}.</p>
      </Panel>

      <SectionHeading>Riwayat poin</SectionHeading>
      {history.length === 0 ? (
        <Empty>
          Belum ada poin. Poin masuk otomatis setelah order selesai diproses.
        </Empty>
      ) : (
        <Panel className="divide-y divide-ink/10 p-0">
          {history.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm sm:px-7 sm:py-4"
            >
              <div>
                <p className="font-medium">
                  {pointKindLabel[h.kind] ?? h.kind}
                </p>
                <p className="text-xs text-ink/65">
                  {h.note ?? ""} · {fmtDate(h.createdAt)}
                </p>
              </div>
              <span
                className={`font-semibold ${h.points > 0 ? "text-emerald-700" : "text-red-700"}`}
              >
                {h.points > 0 ? "+" : ""}
                {h.points}
              </span>
            </div>
          ))}
        </Panel>
      )}
    </>
  );
}
