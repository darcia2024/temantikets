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
import { missionBoard, missionExpired } from "@/lib/missions";
import { fmtDate } from "@/lib/time";
import {
  approveAgent,
  createMission,
  giveMissionPoints,
  giveMissionPointsToAll,
  recordAgentPayout,
  setAgentStatus,
  toggleMission,
} from "./actions";

export const metadata = { title: "Agen" };

export default async function AgentsPage({
  searchParams,
}: PageProps<"/admin/agen">) {
  const sp = await searchParams;
  const db = await getDb();
  const [agents, referred, balances, settings, missions] = await Promise.all([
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
    missionBoard({ includeInactive: true }),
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

      {/* ---------- Missions ---------- */}
      <div id="misi" className="scroll-mt-20" />
      <SectionTitle>
        Misi agen ({missions.filter((m) => m.active).length} aktif)
      </SectionTitle>
      <details className="mb-3 rounded-3xl bg-white p-5 ring-1 ring-ink/5">
        <summary className="cursor-pointer font-medium">
          + Buat misi baru
        </summary>
        <form action={createMission} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_140px_170px]">
            <Field label="Judul misi">
              <Input
                name="title"
                required
                placeholder="Bawa 3 customer baru bulan ini"
                maxLength={80}
              />
            </Field>
            <Field label="Hadiah (poin)">
              <Input
                name="points"
                type="number"
                min={1}
                required
                placeholder="500"
              />
            </Field>
            <Field label="Berlaku sampai (opsional)">
              <Input name="endsOn" type="date" />
            </Field>
          </div>
          <Field label="Keterangan (opsional)">
            <Input
              name="description"
              placeholder="Syarat: customer sudah issued / lunas"
              maxLength={300}
            />
          </Field>
          <SubmitButton>Simpan misi</SubmitButton>
        </form>
      </details>
      {missions.length === 0 ? (
        <Empty>
          Belum ada misi. Buat misi supaya agen semangat cari customer.
        </Empty>
      ) : (
        <div className="space-y-3">
          {missions.map((m) => {
            const expired = missionExpired(m.endsOn);
            const doneCount = active.filter((a) => m.doneBy.has(a.id)).length;
            return (
              <Card
                key={m.id}
                className={`space-y-4 ${m.active ? "" : "opacity-60"}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{m.title}</p>
                    {m.description && (
                      <p className="text-sm text-ink/65">{m.description}</p>
                    )}
                    <p className="mt-1 text-xs text-ink/60">
                      {m.endsOn
                        ? `Berlaku sampai ${fmtDate(m.endsOn)}`
                        : "Tanpa batas waktu"}{" "}
                      · {doneCount}/{active.length} agen sudah dapat
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-brand-50 px-3 py-1.5 text-sm font-semibold text-brand-800 ring-1 ring-brand-200">
                      +{m.points.toLocaleString("id-ID")} poin
                    </span>
                    {expired ? (
                      <Badge tone="gray">Lewat</Badge>
                    ) : m.active ? (
                      <Badge tone="amber">Aktif</Badge>
                    ) : (
                      <Badge tone="gray">Off</Badge>
                    )}
                  </div>
                </div>
                {m.active && active.length > 0 && (
                  <div className="divide-y divide-ink/5 rounded-2xl ring-1 ring-ink/5">
                    {active.map((a) => {
                      const at = m.doneBy.get(a.id);
                      return (
                        <div
                          key={a.id}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                        >
                          <span className="min-w-0 truncate font-medium">
                            {a.name}
                          </span>
                          {at ? (
                            <span className="text-xs font-medium text-ink/65">
                              ✓ Sudah dapat · {fmtDate(at)}
                            </span>
                          ) : (
                            <form
                              action={giveMissionPoints.bind(null, m.id, a.id)}
                            >
                              <SubmitButton className="!px-4 !py-1.5">
                                +{m.points.toLocaleString("id-ID")} poin
                              </SubmitButton>
                            </form>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {m.active && doneCount < active.length && (
                    <form action={giveMissionPointsToAll.bind(null, m.id)}>
                      <SubmitButton
                        variant="secondary"
                        confirm={`Beri ${m.points} poin ke semua agen aktif yang belum dapat?`}
                      >
                        Beri ke semua agen aktif
                      </SubmitButton>
                    </form>
                  )}
                  <form action={toggleMission.bind(null, m.id)}>
                    <SubmitButton variant="secondary">
                      {m.active ? "Matikan misi" : "Aktifkan lagi"}
                    </SubmitButton>
                  </form>
                </div>
              </Card>
            );
          })}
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
