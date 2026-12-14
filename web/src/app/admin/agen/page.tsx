import Link from "next/link";
import { count, desc, isNotNull } from "drizzle-orm";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import { DetailColumns, Monogram, RowGroup } from "@/components/admin-list";
import {
  Badge,
  btn,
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
  updateMission,
} from "./actions";

export const metadata = { title: "Agen" };

function MissionFields({
  m,
}: {
  m?: { title: string; points: number; endsOn: string | null; description: string | null };
}) {
  return (
    <>
          <div className="grid gap-3 sm:grid-cols-2 sm:[&>:first-child]:col-span-2">
            <Field label="Judul misi">
              <Input
                name="title"
                required
                placeholder="Bawa 3 customer baru bulan ini"
                maxLength={80}
                defaultValue={m?.title}
              />
            </Field>
            <Field label="Hadiah (poin)">
              <Input
                name="points"
                type="number"
                min={1}
                required
                placeholder="500"
                defaultValue={m?.points}
              />
            </Field>
            <Field label="Berlaku sampai (opsional)">
              <Input name="endsOn" type="date" defaultValue={m?.endsOn ?? ""} />
            </Field>
          </div>
          <Field label="Keterangan (opsional)">
            <Input
              name="description"
              placeholder="Syarat: customer sudah issued / lunas"
              maxLength={300}
              defaultValue={m?.description ?? ""}
            />
          </Field>
    </>
  );
}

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
  const owed = { IDR: 0, USD: 0 };
  for (const b of balances.values()) {
    owed.IDR += b.IDR;
    owed.USD += b.USD;
  }
  const liveMissions = missions.filter((m) => m.active && !missionExpired(m.endsOn)).length;
  const edit = "cursor-pointer text-sm font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4";


  return (
    <>
      <PageHeader
        title="Agen"
        note={
          pending.length
            ? `${pending.length} pendaftar menunggu persetujuan.`
            : "Tidak ada pendaftar yang menunggu."
        }
        stats={[
          { label: "Agen aktif", value: String(active.length), note: inactive.length ? `${inactive.length} nonaktif` : undefined },
          {
            label: "Customer dari agen",
            value: String(active.reduce((n, a) => n + (referredBy.get(a.id) ?? 0), 0)),
          },
          {
            label: "Komisi belum dicairkan",
            value: fmtCommission(owed.IDR, "IDR"),
            note: owed.USD ? `dan ${fmtCommission(owed.USD, "USD")}` : undefined,
          },
          { label: "Misi berjalan", value: String(liveMissions) },
        ]}
        action={
          <a href="/agen" target="_blank" rel="noopener noreferrer" className={btn.primary}>
            Halaman daftar agen
          </a>
        }
      />
      <Flash sp={sp} />
      <DetailColumns
        main={
          <>
            {pending.length > 0 && (
              <section className="mb-9 rounded-2xl !bg-brand-100 !p-5 text-navy">
                <h2 className="text-lg font-bold">Menunggu persetujuan</h2>
                <ul className="mt-1 divide-y divide-navy/15">
                  {pending.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3 last:pb-0">
                      <div className="min-w-0 text-sm">
                        <Link
                          href={`/admin/customer/${a.id}`}
                          className="text-base font-semibold underline underline-offset-4"
                        >
                          {a.name}
                        </Link>
                        <p className="tabular-nums">{displayWa(a.wa)}</p>
                        {a.agentBank && <p>Rekening: {a.agentBank}</p>}
                        {a.notes && <p className="whitespace-pre-line">{a.notes}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <form action={approveAgent.bind(null, a.id)}>
                          <SubmitButton variant="wa">Setujui dan kabari via WA</SubmitButton>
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
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {active.length === 0 ? (
              <>
                <h2 className="text-lg font-bold">Agen aktif</h2>
                <Empty>Belum ada agen aktif.</Empty>
              </>
            ) : (
              <RowGroup title="Agen aktif" count={active.length}>
                {active.map((a) => {
                  const bal = balances.get(a.id) ?? { IDR: 0, USD: 0 };
                  return (
                    <li key={a.id} className="py-4">
                      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4">
                        <Monogram name={a.name} />
                        <div className="min-w-0">
                          <Link
                            href={`/admin/customer/${a.id}`}
                            className="block truncate text-base font-semibold hover:underline"
                          >
                            {a.name}
                          </Link>
                          <p className="text-sm tabular-nums text-ink/70">
                            {displayWa(a.wa)}, kode {a.referralCode ?? "-"}
                          </p>
                          <p className="text-sm text-ink/70">
                            Membawa {referredBy.get(a.id) ?? 0} customer
                            {a.agentBank && `, rekening ${a.agentBank}`}
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="text-xs text-ink/65">Saldo komisi</p>
                          <p className="text-lg font-bold">{fmtCommission(bal.IDR, "IDR")}</p>
                          {bal.USD !== 0 && (
                            <p className="font-semibold">{fmtCommission(bal.USD, "USD")}</p>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 max-lg:[&_form>button]:w-full max-lg:[&>:not(details)]:flex-1 sm:pl-[3.75rem]">
                        <WaButton href={waLink(a.wa, `Assalamualaikum ${a.name}, `)}>Chat</WaButton>
                        <form action={setAgentStatus.bind(null, a.id)}>
                          <input type="hidden" name="to" value="nonaktif" />
                          <SubmitButton
                            variant="secondary"
                            confirm={`Nonaktifkan agen ${a.name}? Komisi baru berhenti, saldo tetap tercatat.`}
                          >
                            Nonaktifkan
                          </SubmitButton>
                        </form>
                        <details className="max-lg:basis-full lg:open:basis-full">
                          <summary className={edit}>Catat pencairan</summary>
                  <form
                    action={recordAgentPayout.bind(null, a.id)}
                    className="mt-3 space-y-3"
                  >
                    <div className="grid grid-cols-3 gap-2">
                      <Field label="Jenis">
                        <Select name="kind" defaultValue="cair">
                          <option value="cair">Dicairkan</option>
                          <option value="koreksi">Tambah (koreksi)</option>
                          <option value="kurang">Kurangi (koreksi)</option>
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
                      </div>
                    </li>
                  );
                })}
              </RowGroup>
            )}

            {inactive.length > 0 && (
              <RowGroup title="Nonaktif" count={inactive.length}>
                {inactive.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-4 py-3">
                    <Link
                      href={`/admin/customer/${a.id}`}
                      className="font-medium underline underline-offset-4"
                    >
                      {a.name}
                    </Link>
                    <form action={approveAgent.bind(null, a.id)}>
                      <SubmitButton variant="secondary">Aktifkan lagi</SubmitButton>
                    </form>
                  </li>
                ))}
              </RowGroup>
            )}
          </>
        }
        side={
          <>
            <h2 id="misi" className="scroll-mt-20 text-lg font-bold lg:text-xl">
              Misi agen
            </h2>
            {missions.length === 0 && (
              <p className="mt-2 text-sm text-ink/70">
                Belum ada misi. Buat misi supaya agen semangat cari customer.
              </p>
            )}
            <ul className="divide-y divide-ink/10">
              {missions.map((m) => {
                const expired = missionExpired(m.endsOn);
                const doneCount = active.filter((a) => m.doneBy.has(a.id)).length;
                return (
                  <li key={m.id} className="py-4">
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold">{m.title}</p>
                      <p className="shrink-0 font-bold tabular-nums text-brand-700">
                        +{m.points.toLocaleString("id-ID")} poin
                      </p>
                    </div>
                    {m.description && <p className="text-sm text-ink/70">{m.description}</p>}
                    <div className="mt-2 flex items-center gap-3 text-xs text-ink/70">
                      <span aria-hidden className="h-1.5 flex-1 rounded-full bg-ink/10">
                        <span
                          className="block h-full rounded-full bg-brand-500"
                          style={{ width: `${active.length ? (doneCount / active.length) * 100 : 0}%` }}
                        />
                      </span>
                      <span className="tabular-nums">
                        {doneCount} dari {active.length} agen
                      </span>
                    </div>
                    <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink/70">
                      <Badge tone={m.active && !expired ? "blue" : "gray"}>
                        {expired ? "Lewat" : m.active ? "Aktif" : "Mati"}
                      </Badge>
                      {m.endsOn ? `Sampai ${fmtDate(m.endsOn)}` : "Tanpa batas waktu"}
                    </p>
                    <details className="mt-3">
                      <summary className={edit}>Beri poin atau ubah</summary>
                      <div className="mt-3 space-y-3">
                {m.active && active.length > 0 && (
                  <div className="divide-y divide-ink/15 border-y border-ink/15">
                    {active.map((a) => {
                      const at = m.doneBy.get(a.id);
                      return (
                        <div
                          key={a.id}
                          className="flex items-center justify-between gap-3 py-2.5 text-sm"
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
                        <form action={updateMission.bind(null, m.id)} className="space-y-3">
                          <MissionFields m={m} />
                          <SubmitButton>Simpan perubahan</SubmitButton>
                        </form>
                        <div className="flex flex-wrap gap-2 border-t border-ink/15 pt-3">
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
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
            <details className="mt-2 rounded-2xl bg-brand-50 p-4">
              <summary className="cursor-pointer font-semibold">Buat misi baru</summary>
        <form action={createMission} className="mt-4 space-y-3">
          <MissionFields />
          <SubmitButton>Simpan misi</SubmitButton>
        </form>
            </details>

            <SectionTitle>Aturan komisi</SectionTitle>
            <dl className="divide-y divide-ink/10 text-sm">
              {[
                ["Tiket sekali jalan", fmtCommission(r.ticketOnewayIdr, "IDR")],
                ["Tiket pulang pergi", fmtCommission(r.ticketReturnIdr, "IDR")],
                ["VOA", fmtCommission(r.voaPerPaxUsd, "USD")],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt>{k}</dt>
                  <dd className="font-semibold tabular-nums">{v} per orang</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-sm text-ink/70">
              Komisi tiket masuk saat Issued, VOA saat Lunas, untuk customer yang diajak agen itu. Ubah
              angkanya di{" "}
              <Link href="/admin/lainnya" className="text-brand-700 underline underline-offset-4">
                Pengaturan
              </Link>
              . Link pendaftaran:{" "}
              <a className="break-all text-brand-700 underline underline-offset-4" href="/agen" target="_blank">
                {appUrl("/agen")}
              </a>
            </p>
          </>
        }
      />
    </>
  );
}
