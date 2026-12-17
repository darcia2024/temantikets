import Link from "next/link";
import { and, count, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import { DetailColumns, Monogram, RowGroup } from "@/components/admin-list";
import {
  btn,
  Empty,
  Field,
  Input,
  PageHeader,
  SectionTitle,
  Select,
  Textarea,
  WaButton,
} from "@/components/ui";
import { getDb, schema } from "@/db";
import { agentBalances, agentKindLabel, fmtCommission } from "@/lib/agents";
import { displayWa } from "@/lib/phone";
import { getSettings } from "@/lib/settings";
import { appUrl, waLink } from "@/lib/wa";
import { checksOn, isDeletableEntry, levelInfo, missionLabel, missionPoints, MISSION_SERVICES } from "@/lib/agent-missions";
import { fmtDate, todayWib } from "@/lib/time";
import {
  addAgent,
  approveAgent,
  deleteAgentLedger,
  deleteAgentPickupPoints,
  recordAgentPayout,
  recordAgentPickup,
  savePoster,
  saveMissionRules,
  setAgentStatus,
} from "./actions";

export const metadata = { title: "Agen" };

export default async function AgentsPage({
  searchParams,
}: PageProps<"/admin/agen">) {
  const sp = await searchParams;
  const db = await getDb();
  const [agents, referred, balances, settings, todayChecks] = await Promise.all([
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
    checksOn(todayWib()),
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
  const mr = settings.agentMissions;
  const levelPts = await missionPoints(active.map((a) => a.id));
  const ticked = new Map<number, string[]>();
  for (const c of todayChecks) ticked.set(c.agentId, [...(ticked.get(c.agentId) ?? []), missionLabel[c.service]]);
  const activeToday = active.filter((a) => ticked.has(a.id)).length;
  // Recent money and pickup points per agent, so a wrong entry can be found and deleted.
  const ids = active.map((a) => a.id);
  const [ledgerRows, loosePoints] = ids.length
    ? await Promise.all([
        db
          .select({ l: schema.agentLedger, voa: schema.voaOrders.code, booking: schema.bookings.code })
          .from(schema.agentLedger)
          .leftJoin(schema.voaOrders, eq(schema.voaOrders.id, schema.agentLedger.voaId))
          .leftJoin(schema.bookings, eq(schema.bookings.id, schema.agentLedger.bookingId))
          .where(inArray(schema.agentLedger.agentId, ids))
          .orderBy(desc(schema.agentLedger.createdAt), desc(schema.agentLedger.id)),
        db
          .select()
          .from(schema.agentMissionChecks)
          .where(
            and(
              inArray(schema.agentMissionChecks.agentId, ids),
              eq(schema.agentMissionChecks.service, "jemput"),
              isNull(schema.agentMissionChecks.voaId),
              isNull(schema.agentMissionChecks.ledgerId),
            ),
          )
          .orderBy(desc(schema.agentMissionChecks.day)),
      ])
    : [[], []];
  const historyOf = (id: number) => ledgerRows.filter((r) => r.l.agentId === id).slice(0, 20);
  const pointsOf = (id: number) => loosePoints.filter((c) => c.agentId === id);
  const edit = "cursor-pointer text-sm font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4";


  return (
    <>
      <PageHeader
        title="Agen"
        note={
          <>
            {pending.length
              ? `${pending.length} pendaftar menunggu persetujuan. `
              : "Tidak ada pendaftar yang menunggu. "}
            <a href="#tambah" className="font-semibold underline underline-offset-4">
              + Tambah agen sendiri
            </a>
          </>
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
          { label: "Misi hari ini", value: `${activeToday}/${active.length}`, note: "agen sudah menyebar" },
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
                          <p className="text-sm text-ink/70">
                            Level {levelInfo(levelPts.get(a.id) ?? 0, mr).level} ({(levelPts.get(a.id) ?? 0).toLocaleString("id-ID")} poin)
                            {" · "}hari ini: {ticked.get(a.id)?.join(", ") ?? "belum ada misi"}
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
                        <details className="max-lg:basis-full lg:open:basis-full">
                          <summary className={edit}>Catat jemput</summary>
                          <form action={recordAgentPickup.bind(null, a.id)} className="mt-3 space-y-3">
                            <div className="grid grid-cols-3 gap-2">
                              <Field label="Tanggal">
                                <Input name="day" type="date" required defaultValue={todayWib()} />
                              </Field>
                              <Field label="Fee (Rp)">
                                <Input name="fee" inputMode="numeric" defaultValue={String(mr.pickupFeeIdr)} />
                              </Field>
                              <Field label="Poin">
                                <Input name="points" type="number" min={0} max={1000} defaultValue={mr.pickupPoints} />
                              </Field>
                            </div>
                            <Field label="Catatan">
                              <Input name="note" maxLength={120} placeholder="VOA-DES26-002, Pak Kasman" />
                            </Field>
                            <SubmitButton variant="secondary">Simpan jemput</SubmitButton>
                          </form>
                        </details>
                        <details className="max-lg:basis-full lg:open:basis-full">
                          <summary className={edit}>Riwayat dan koreksi</summary>
                          {historyOf(a.id).length === 0 && pointsOf(a.id).length === 0 ? (
                            <p className="mt-3 text-sm text-ink/70">Belum ada catatan saldo.</p>
                          ) : (
                            <ul className="mt-3 divide-y divide-ink/10 text-sm">
                              {historyOf(a.id).map(({ l, voa, booking }) => (
                                <li key={`l${l.id}`} className="flex items-center justify-between gap-4 py-2.5">
                                  <span className="min-w-0">
                                    <span className="block font-semibold">
                                      {agentKindLabel[l.kind] ?? l.kind}
                                      {(voa ?? booking) && ` ${voa ?? booking}`}
                                    </span>
                                    <span className="block truncate text-xs text-ink/65">
                                      {fmtDate(l.createdAt)}
                                      {l.note && ` · ${l.note}`}
                                    </span>
                                  </span>
                                  <span className="flex shrink-0 items-center gap-3">
                                    <span className="font-semibold tabular-nums">
                                      {l.amount > 0 ? "+" : "−"}
                                      {fmtCommission(Math.abs(l.amount), l.currency)}
                                    </span>
                                    {isDeletableEntry(l) && (
                                      <form action={deleteAgentLedger.bind(null, a.id, l.id)}>
                                        <SubmitButton
                                          variant="secondary"
                                          confirm={`Hapus catatan ${agentKindLabel[l.kind] ?? l.kind} ${fmtCommission(Math.abs(l.amount), l.currency)}?${l.kind === "jemput" ? " Poin jemputnya ikut terhapus." : ""}`}
                                        >
                                          Hapus
                                        </SubmitButton>
                                      </form>
                                    )}
                                  </span>
                                </li>
                              ))}
                              {pointsOf(a.id).map((c) => (
                                <li key={`c${c.id}`} className="flex items-center justify-between gap-4 py-2.5">
                                  <span className="min-w-0">
                                    <span className="block font-semibold">Poin jemput tanpa fee</span>
                                    <span className="block text-xs text-ink/65">{c.day}</span>
                                  </span>
                                  <span className="flex shrink-0 items-center gap-3">
                                    <span className="font-semibold tabular-nums">+{c.points} poin</span>
                                    <form action={deleteAgentPickupPoints.bind(null, a.id, c.id)}>
                                      <SubmitButton variant="secondary" confirm={`Hapus ${c.points} poin jemput tanggal ${c.day}?`}>
                                        Hapus
                                      </SubmitButton>
                                    </form>
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                          <p className="mt-2 text-xs text-ink/65">
                            Yang bisa dihapus: pencairan, koreksi, dan jemput yang dicatat manual. Komisi, bonus level,
                            dan jemput dari order VOA ikut ordernya. Kalau poin jemput dihapus dan level agen turun,
                            bonus level itu ikut ditarik.
                          </p>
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
            <h2 id="tambah" className="scroll-mt-20 text-lg font-bold lg:text-xl">
              Tambah agen
            </h2>
            <p className="mt-1 text-sm text-ink/70">
              Langsung aktif tanpa daftar. Kalau nomor WA-nya sudah jadi customer, akun itu yang dijadikan agen.
              Setelah disimpan, WA kebuka dengan pesan sambutan dan link masuk untuk agennya.
            </p>
            <form action={addAgent} className="mt-3 space-y-3">
              <Field label="Nama">
                <Input name="name" maxLength={120} autoComplete="off" placeholder="Boleh kosong kalau sudah jadi customer" />
              </Field>
              <Field label="Nomor WhatsApp">
                <Input name="wa" type="tel" inputMode="tel" required autoComplete="off" placeholder="0812 3456 7890" />
              </Field>
              <Field label="Rekening pencairan komisi (boleh nanti)">
                <Textarea name="bank" rows={2} maxLength={200} placeholder="Bank, nomor rekening, atas nama" />
              </Field>
              <SubmitButton>Jadikan agen dan kabari via WA</SubmitButton>
            </form>

            <h2 id="misi" className="mt-10 scroll-mt-20 text-lg font-bold lg:text-xl">
              Misi harian
            </h2>
            <p className="mt-1 text-sm text-ink/70">
              Tiap hari agen menyebar poster di bawah, lalu centang sendiri: +{mr.pointsPerMission} poin per misi.
              Tiap {mr.pointsPerLevel} poin naik level, bonusnya otomatis masuk saldo komisi agen.
            </p>
            <ul className="mt-2 divide-y divide-ink/10">
              {MISSION_SERVICES.map((s) => {
                const p = mr.posters[s];
                const n = todayChecks.filter((c) => c.service === s).length;
                return (
                  <li key={s} className="py-4">
                    <div className="flex gap-3">
                      {p.token ? (
                        <a href={`/f/${p.token}`} target="_blank" rel="noopener noreferrer" className="shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element -- poster served from the files table */}
                          <img src={`/f/${p.token}`} alt={`Poster ${missionLabel[s]}`} className="h-24 w-[4.5rem] rounded-lg bg-brand-100 object-cover" />
                        </a>
                      ) : (
                        <span className="flex h-24 w-[4.5rem] shrink-0 items-center justify-center rounded-lg bg-brand-100 px-1 text-center text-xs text-ink/60">
                          Belum ada poster
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold">{missionLabel[s]}</p>
                        <p className="text-sm text-ink/70">
                          Hari ini {n} dari {active.length} agen
                        </p>
                        <p className="mt-1 line-clamp-2 text-sm text-ink/70">{p.caption}</p>
                      </div>
                    </div>
                    <details className="mt-3">
                      <summary className={edit}>{p.token ? "Ganti poster atau teks" : "Upload poster"}</summary>
                      <form action={savePoster.bind(null, s)} className="mt-3 space-y-3">
                        <Field label="Poster (foto)">
                          <input
                            type="file"
                            name="poster"
                            accept="image/jpeg,image/png,image/webp"
                            className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-100 file:px-4 file:py-2 file:font-semibold file:text-navy"
                          />
                        </Field>
                        <Field label="Teks yang ikut dibagikan (link agen ditambah otomatis)">
                          <Textarea name="caption" rows={3} maxLength={500} defaultValue={p.caption} />
                        </Field>
                        <SubmitButton>Simpan</SubmitButton>
                      </form>
                    </details>
                  </li>
                );
              })}
            </ul>

            <SectionTitle>Level dan hadiah</SectionTitle>
            <form action={saveMissionRules} className="space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" name="enabled" defaultChecked={mr.enabled} className="size-5 shrink-0" />
                Misi harian berjalan
              </label>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Poin per misi">
                  <Input name="pointsPerMission" type="number" min={1} required defaultValue={mr.pointsPerMission} />
                </Field>
                <Field label="Poin per level">
                  <Input name="pointsPerLevel" type="number" min={1} required defaultValue={mr.pointsPerLevel} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <Field key={i} label={i === 5 ? "Level 6 dst. (Rp)" : `Level ${i + 1} (Rp)`}>
                    <Input
                      name="reward"
                      inputMode="numeric"
                      defaultValue={mr.levelRewardsIdr[i] ?? ""}
                      placeholder={i ? "" : "50000"}
                    />
                  </Field>
                ))}
              </div>
              <p className="text-xs text-ink/65">
                Kosongkan level yang tidak dipakai: hadiah terakhir yang terisi berlaku untuk level setelahnya.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Fee per jemput (Rp)">
                  <Input name="pickupFeeIdr" inputMode="numeric" defaultValue={String(mr.pickupFeeIdr)} />
                </Field>
                <Field label="Poin per jemput">
                  <Input name="pickupPoints" type="number" min={0} max={1000} defaultValue={mr.pickupPoints} />
                </Field>
              </div>
              <SubmitButton>Simpan aturan</SubmitButton>
            </form>
            <SectionTitle>Aturan komisi</SectionTitle>
            <dl className="divide-y divide-ink/10 text-sm">
              {[
                ["Tiket sekali jalan", fmtCommission(r.ticketOnewayIdr, "IDR")],
                ["Tiket pulang pergi", fmtCommission(r.ticketReturnIdr, "IDR")],
                ["VOA, per orang", fmtCommission(r.voaPerPaxUsd, "USD")],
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
