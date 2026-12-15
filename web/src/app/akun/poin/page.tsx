import Link from "next/link";
import { and, count, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Panel, SectionHeading } from "@/components/public-shell";
import { btn, Empty } from "@/components/ui";
import { ensureReferralCode, requireMember } from "@/lib/member";
import { fmtMoney } from "@/lib/money";
import { pointBalance, pointHistory, pointKindLabel, pointNote } from "@/lib/points";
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
  const isAgent = me.agentStatus === "aktif";
  const link = appUrl(`/request?ref=${code}`);
  const share = `https://wa.me/?text=${encodeURIComponent(
    `Pesan tiket Jakarta - Kairo & Visa on Arrival Mesir di Temantiket. Pakai kode ajakan ${code} ya: ${link}`,
  )}`;

  return (
    <>
      <h1 className="text-xl font-bold tracking-[-0.022em] sm:text-3xl">
        Poin
      </h1>
      <Panel className="mt-1 border-t-0 pt-0 text-navy sm:mt-3 sm:pt-0">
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

      {isAgent ? (
        <>
          <SectionHeading>Kamu agen Temantiket</SectionHeading>
          <Panel className="space-y-3 pt-4 text-sm text-ink/80 sm:pt-6">
            <p>
              Customer yang kamu ajak memberi <span className="font-semibold">komisi uang</span>, bukan poin. Poin agen
              datang dari menyelesaikan misi.
            </p>
            <Link href="/akun/agen?tab=misi" className={`${btn.secondary} w-full sm:w-auto`}>
              Lihat misi agen
            </Link>
          </Panel>
        </>
      ) : (
        <>
      <SectionHeading>Ajak teman</SectionHeading>
      <Panel className="space-y-3 pt-4 sm:pt-6">
        <p className="text-sm text-ink/80">
          Teman yang pesan pakai kodemu: kamu dapat{" "}
          <span className="font-semibold">{rules.referralBonus} poin</span> (
          {fmtMoney(rules.referralBonus * rules.pointValueIdr, "IDR")}) setelah
          order pertamanya jadi.
        </p>
        <div>
          <p className="text-xs text-ink/65">Kode ajakan kamu</p>
          <p className="text-2xl font-bold tracking-wide tabular-nums text-brand-700">
            {code}
          </p>
        </div>
        <a
          href={share}
          target="_blank"
          rel="noopener noreferrer"
          className={`${btn.wa} w-full sm:w-auto`}
        >
          Bagikan lewat WhatsApp
        </a>
        <p className="text-xs text-ink/65">
          {friends[0].n} teman pakai kodemu · {paid.n} sudah order
        </p>
      </Panel>
        </>
      )}

      <SectionHeading>Cara dapat poin</SectionHeading>
      <Panel className="space-y-1 pt-4 text-sm text-ink/80 sm:pt-6">
        {isAgent && (
          <p>
            • <Link href="/akun/agen?tab=misi" className="font-semibold text-brand-700 underline underline-offset-4">Misi agen</Link>: poin sesuai misi, masuk setelah misi selesai.
          </p>
        )}
        {settings.games.enabled && settings.games.dailyMax > 0 && (
          <p>
            • <Link href="/akun/main" className="font-semibold text-brand-700 underline underline-offset-4">Main dan absen</Link>: sampai{" "}
            {settings.games.dailyMax} poin per hari.
          </p>
        )}
        <p>
          • Tiket pesawat: poin dihitung dari nilai pesanan, masuk saat tiket
          issued.
        </p>
        <p>
          • Visa on Arrival Mesir: {rules.voaPerPax} poin per orang, masuk saat
          lunas.
        </p>
        {!isAgent && <p>• Ajak teman: {rules.referralBonus} poin per teman.</p>}
        <p>• 1 poin = {fmtMoney(rules.pointValueIdr, "IDR")}.</p>
      </Panel>

      <SectionHeading>Riwayat poin</SectionHeading>
      {history.length === 0 ? (
        <Empty>
          Belum ada poin. Poin masuk otomatis setelah order selesai diproses.
        </Empty>
      ) : (
        <Panel className="divide-y divide-ink/15 border-b p-0">
          {history.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between gap-3 py-3 text-sm sm:py-4"
            >
              <div>
                <p className="font-medium">
                  {pointKindLabel[h.kind] ?? h.kind}
                </p>
                <p className="text-xs text-ink/65">
                  {pointNote(h.note)} · {fmtDate(h.createdAt)}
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
