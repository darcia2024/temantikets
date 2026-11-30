import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { Card, Empty, SectionTitle } from "@/components/ui";
import { getDb, schema } from "@/db";
import {
  agentBalance,
  agentHistory,
  agentKindLabel,
  fmtCommission,
} from "@/lib/agents";
import { ensureReferralCode, requireMember } from "@/lib/member";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/time";
import { appUrl, waLink } from "@/lib/wa";

export const metadata = { title: "Agen" };

export default async function AgenAkunPage() {
  const me = await requireMember();
  if (me.agentStatus !== "aktif") {
    return (
      <>
        <h1 className="font-display text-4xl font-extrabold uppercase italic leading-none text-brand-700">
          Agen
        </h1>
        <Card className="mt-4 space-y-2 text-sm text-ink/75">
          {me.agentStatus === "menunggu" ? (
            <p>
              Pendaftaran agenmu sedang dicek. Temantiket akan mengabari lewat
              WhatsApp.
            </p>
          ) : (
            <>
              <p>
                Dapat komisi dari setiap tiket dan VOA yang kamu bantu jual.
              </p>
              <Link
                href="/agen"
                className="inline-block font-semibold text-brand-700 underline"
              >
                Daftar jadi agen
              </Link>
            </>
          )}
        </Card>
      </>
    );
  }

  const db = await getDb();
  const settings = await getSettings();
  const r = settings.agent;
  const [balance, history, code, customers] = await Promise.all([
    agentBalance(me.id),
    agentHistory(me.id),
    ensureReferralCode(me),
    db
      .select({ n: count() })
      .from(schema.customers)
      .where(eq(schema.customers.referredById, me.id)),
  ]);
  const link = appUrl(`/?ref=${code}`);
  const share = `https://wa.me/?text=${encodeURIComponent(
    `Mau pesan tiket Jakarta - Kairo atau VOA Mesir Express? Lewat Temantiket aja, langsung dibantu via WhatsApp: ${link}`,
  )}`;
  const ownerWa = process.env.OWNER_WA || "6281311506025";
  const cair = waLink(
    ownerWa,
    `Assalamualaikum Temantiket, saya ${me.name} (agen ${code}) mau mencairkan komisi.\nSaldo di akun: ${fmtCommission(balance.IDR, "IDR")}` +
      (balance.USD ? ` + ${fmtCommission(balance.USD, "USD")}` : "") +
      (me.agentBank ? `\nRekening: ${me.agentBank}` : ""),
  );

  return (
    <>
      <h1 className="font-display text-4xl font-extrabold uppercase italic leading-none text-brand-700">
        Agen
      </h1>
      <Card className="mt-4 text-center">
        <p className="text-sm text-ink/60">Saldo komisi</p>
        <p className="font-display text-5xl font-extrabold italic text-brand-700">
          {fmtCommission(balance.IDR, "IDR")}
        </p>
        {balance.USD !== 0 && (
          <p className="text-lg font-semibold text-brand-700">
            + {fmtCommission(balance.USD, "USD")}
          </p>
        )}
        <a
          href={cair}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block rounded-xl bg-[#1fa855] px-4 py-2.5 text-sm font-semibold text-white"
        >
          Minta pencairan via WhatsApp
        </a>
      </Card>

      <SectionTitle>Link & kode agen</SectionTitle>
      <Card className="space-y-3">
        <div className="rounded-xl bg-brand-50 p-3 text-center ring-1 ring-brand-100">
          <p className="text-xs text-ink/55">Kode agen</p>
          <p className="font-mono text-2xl font-bold tracking-widest text-brand-700">
            {code}
          </p>
          <p className="mt-1 break-all text-xs text-ink/55">{link}</p>
        </div>
        <a
          href={share}
          target="_blank"
          rel="noopener noreferrer"
          className="block rounded-xl bg-ink px-4 py-2.5 text-center text-sm font-semibold text-white"
        >
          Bagikan link lewat WhatsApp
        </a>
        <p className="text-xs text-ink/55">
          {customers[0].n} customer tercatat lewat kodemu.
        </p>
      </Card>

      <SectionTitle>Komisi</SectionTitle>
      <Card className="space-y-1 text-sm text-ink/75">
        <p>
          • Tiket pulang-pergi: {fmtCommission(r.ticketReturnIdr, "IDR")} per
          penumpang
        </p>
        <p>
          • Tiket sekali jalan: {fmtCommission(r.ticketOnewayIdr, "IDR")} per
          penumpang
        </p>
        <p>
          • VOA Mesir Express: {fmtCommission(r.voaPerPaxUsd, "USD")} per orang
        </p>
        <p className="pt-1 text-xs text-ink/55">
          Komisi tiket masuk saat issued, VOA saat lunas. Tiket yang direfund
          menarik kembali komisinya.
        </p>
      </Card>

      <SectionTitle>Riwayat</SectionTitle>
      {history.length === 0 ? (
        <Empty>
          Belum ada komisi. Komisi masuk otomatis setelah order customermu
          diproses.
        </Empty>
      ) : (
        <Card className="divide-y divide-gray-100 p-0">
          {history.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium">
                  {agentKindLabel[h.kind] ?? h.kind}
                </p>
                <p className="text-xs text-ink/55">
                  {h.note ?? ""} ·{" "}
                  {fmtDate(h.createdAt.toISOString().slice(0, 10))}
                </p>
              </div>
              <span
                className={`font-semibold ${h.amount > 0 ? "text-emerald-700" : "text-red-700"}`}
              >
                {h.amount > 0 ? "+" : "-"}
                {fmtCommission(Math.abs(h.amount), h.currency)}
              </span>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}
