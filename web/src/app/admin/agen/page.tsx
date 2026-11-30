import Link from "next/link";
import { count, desc, isNotNull } from "drizzle-orm";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  Card,
  Empty,
  Field,
  Input,
  PageHeader,
  SectionTitle,
  Select,
  WaButton,
} from "@/components/ui";
import { getDb, schema } from "@/db";
import { agentBalances, fmtCommission } from "@/lib/agents";
import { displayWa } from "@/lib/phone";
import { getSettings } from "@/lib/settings";
import { appUrl, waLink } from "@/lib/wa";
import { approveAgent, recordAgentPayout, setAgentStatus } from "./actions";

export const metadata = { title: "Agen" };

export default async function AgentsPage({
  searchParams,
}: PageProps<"/admin/agen">) {
  const sp = await searchParams;
  const db = await getDb();
  const [agents, referred, balances, settings] = await Promise.all([
    db
      .select()
      .from(schema.customers)
      .where(isNotNull(schema.customers.agentStatus))
      .orderBy(desc(schema.customers.createdAt)),
    db
      .select({ id: schema.customers.referredById, n: count() })
      .from(schema.customers)
      .where(isNotNull(schema.customers.referredById))
      .groupBy(schema.customers.referredById),
    agentBalances(),
    getSettings(),
  ]);
  const referredBy = new Map(referred.map((r) => [r.id, r.n]));
  const pending = agents.filter((a) => a.agentStatus === "menunggu");
  const active = agents.filter((a) => a.agentStatus === "aktif");
  const inactive = agents.filter((a) => a.agentStatus === "nonaktif");
  const r = settings.agent;

  return (
    <>
      <PageHeader title="Agen" back="/admin/lainnya" />
      <Flash sp={sp} />
      <Card className="text-sm text-gray-600">
        Komisi: tiket sekali jalan {fmtCommission(r.ticketOnewayIdr, "IDR")},
        pulang-pergi {fmtCommission(r.ticketReturnIdr, "IDR")} per penumpang
        (masuk saat Issued), VOA {fmtCommission(r.voaPerPaxUsd, "USD")} per
        orang (saat Lunas). Berlaku untuk customer yang &quot;Diajak oleh&quot;
        agen ini. Ubah angkanya di Lainnya. Pendaftaran publik:{" "}
        <a className="text-brand-600 underline" href="/agen" target="_blank">
          {appUrl("/agen")}
        </a>
      </Card>

      <SectionTitle>Menunggu persetujuan ({pending.length})</SectionTitle>
      {pending.length === 0 ? (
        <Empty>Belum ada pendaftar baru.</Empty>
      ) : (
        <div className="space-y-3">
          {pending.map((a) => (
            <Card key={a.id} className="space-y-2 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link
                    href={`/admin/customer/${a.id}`}
                    className="font-semibold underline"
                  >
                    {a.name}
                  </Link>
                  <p className="text-gray-500">{displayWa(a.wa)}</p>
                </div>
                <Badge tone="amber">Menunggu</Badge>
              </div>
              {a.agentBank && <p>Rekening: {a.agentBank}</p>}
              {a.notes && (
                <p className="whitespace-pre-line text-gray-600">{a.notes}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <form action={approveAgent.bind(null, a.id)}>
                  <SubmitButton variant="wa">
                    Setujui & kirim info via WA
                  </SubmitButton>
                </form>
                <form action={setAgentStatus.bind(null, a.id)}>
                  <input type="hidden" name="to" value="tolak" />
                  <SubmitButton
                    variant="secondary"
                    confirm={`Tolak pendaftaran agen ${a.name}?`}
                  >
                    Tolak
                  </SubmitButton>
                </form>
              </div>
            </Card>
          ))}
        </div>
      )}

      <SectionTitle>Agen aktif ({active.length})</SectionTitle>
      {active.length === 0 ? (
        <Empty>Belum ada agen aktif.</Empty>
      ) : (
        <div className="space-y-3">
          {active.map((a) => {
            const bal = balances.get(a.id) ?? { IDR: 0, USD: 0 };
            return (
              <Card key={a.id} className="space-y-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/admin/customer/${a.id}`}
                      className="font-semibold underline"
                    >
                      {a.name}
                    </Link>
                    <p className="text-gray-500">
                      {displayWa(a.wa)} · kode {a.referralCode ?? "-"} ·{" "}
                      {referredBy.get(a.id) ?? 0} customer
                    </p>
                    {a.agentBank && (
                      <p className="text-gray-500">Rekening: {a.agentBank}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-500">Saldo komisi</p>
                    <p className="font-semibold">
                      {fmtCommission(bal.IDR, "IDR")}
                    </p>
                    {bal.USD !== 0 && (
                      <p className="font-semibold">
                        {fmtCommission(bal.USD, "USD")}
                      </p>
                    )}
                  </div>
                </div>
                <details className="rounded-lg bg-gray-50 p-3">
                  <summary className="cursor-pointer font-medium">
                    Catat pencairan / koreksi
                  </summary>
                  <form
                    action={recordAgentPayout.bind(null, a.id)}
                    className="mt-3 space-y-3"
                  >
                    <div className="grid grid-cols-3 gap-2">
                      <Field label="Jenis">
                        <Select name="kind" defaultValue="cair">
                          <option value="cair">Dicairkan</option>
                          <option value="koreksi">Tambah (koreksi)</option>
                        </Select>
                      </Field>
                      <Field label="Mata uang">
                        <Select name="currency" defaultValue="IDR">
                          <option>IDR</option>
                          <option>USD</option>
                        </Select>
                      </Field>
                      <Field label="Nominal">
                        <Input name="amount" inputMode="decimal" required />
                      </Field>
                    </div>
                    <Field label="Catatan">
                      <Input name="note" placeholder="Transfer BSI 30/11" />
                    </Field>
                    <SubmitButton variant="secondary">Simpan</SubmitButton>
                  </form>
                </details>
                <div className="flex flex-wrap gap-2">
                  <WaButton href={waLink(a.wa, `Assalamualaikum ${a.name}, `)}>
                    Chat
                  </WaButton>
                  <form action={setAgentStatus.bind(null, a.id)}>
                    <input type="hidden" name="to" value="nonaktif" />
                    <SubmitButton
                      variant="secondary"
                      confirm={`Nonaktifkan agen ${a.name}? Komisi baru berhenti, saldo tetap tercatat.`}
                    >
                      Nonaktifkan
                    </SubmitButton>
                  </form>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {inactive.length > 0 && (
        <>
          <SectionTitle>Nonaktif</SectionTitle>
          <Card className="divide-y divide-gray-100 p-0 text-sm">
            {inactive.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between px-4 py-3"
              >
                <Link href={`/admin/customer/${a.id}`} className="underline">
                  {a.name}
                </Link>
                <form action={approveAgent.bind(null, a.id)}>
                  <SubmitButton variant="secondary">Aktifkan lagi</SubmitButton>
                </form>
              </div>
            ))}
          </Card>
        </>
      )}
    </>
  );
}
