import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, schema } from "@/db";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, PageHeader, WaButton } from "@/components/ui";
import { debtLine, dueText } from "@/lib/debts";
import { idParam } from "@/lib/form";
import { fmtMoney } from "@/lib/money";
import { fmtDate, todayWib } from "@/lib/time";
import { waLink } from "@/lib/wa";
import { deleteDebt, deleteDebtPayment, payDebt, updateDebt } from "../actions";
import { DebtFields } from "../debt-fields";

export const metadata = { title: "Detail hutang" };

export default async function DebtPage({ params, searchParams }: PageProps<"/admin/hutang/[id]">) {
  const id = idParam((await params).id);
  const sp = await searchParams;
  const db = await getDb();
  const row = await db.query.debts.findFirst({ where: eq(schema.debts.id, id) });
  if (!row) notFound();
  const payments = await db
    .select()
    .from(schema.debtPayments)
    .where(eq(schema.debtPayments.debtId, id))
    .orderBy(asc(schema.debtPayments.paidOn), asc(schema.debtPayments.id));
  const d = debtLine(row, payments);
  const theirs = d.direction === "piutang";
  const money = (n: number) => fmtMoney(n, d.currency);
  const remind =
    `Assalamualaikum ${d.person}, maaf mengingatkan soal pinjaman tanggal ${fmtDate(d.startedOn)}. ` +
    `Sisanya ${money(d.left)}${d.dueOn ? `, jatuh tempo ${fmtDate(d.dueOn)}` : ""}. Kalau sudah ada, kabari ya. Terima kasih.`;

  return (
    <>
      <PageHeader
        title={d.person}
        back={`/admin/hutang${theirs ? "" : "?arah=hutang"}`}
        note={theirs ? "Hutang ke gue" : "Gue yang hutang"}
        stats={[
          { label: "Sisa", value: d.settled ? "Lunas" : money(d.left), note: dueText(d.late) ?? undefined },
          { label: "Jumlah awal", value: money(d.amount), note: fmtDate(d.startedOn) },
          { label: "Sudah dibayar", value: money(d.paid), note: `${payments.length} kali` },
          ...(d.dueOn ? [{ label: "Jatuh tempo", value: fmtDate(d.dueOn) }] : []),
        ]}
      />
      <Flash sp={sp} />
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-14">
        <div className="min-w-0 space-y-8">
          {!d.settled && (
            <section className="rounded-2xl bg-brand-200 p-5 text-navy">
              <h2 className="text-lg font-bold">{theirs ? "Catat uang yang dibayar" : "Catat bayar hutang"}</h2>
              <form action={payDebt.bind(null, id)} className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label={`Nominal (${d.currency})`}>
                    <Input name="amount" inputMode="decimal" autoComplete="off" />
                  </Field>
                  <Field label="Tanggal">
                    <Input name="paidOn" type="date" max={todayWib()} defaultValue={todayWib()} />
                  </Field>
                </div>
                <Field label="Catatan (opsional)">
                  <Input name="note" maxLength={500} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  <SubmitButton>Catat cicilan</SubmitButton>
                  <SubmitButton variant="secondary" name="all" value="1" confirm={`Catat lunas ${money(d.left)}?`}>
                    Lunas semua
                  </SubmitButton>
                </div>
              </form>
            </section>
          )}
          <section>
            <h2 className="text-lg font-bold">Riwayat pembayaran</h2>
            {payments.length === 0 ? (
              <p className="mt-2 text-ink/70">Belum ada pembayaran.</p>
            ) : (
              <ul className="mt-1 divide-y divide-ink/10">
                {payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-4 py-3">
                    <span className="min-w-0">
                      <span className="block font-semibold tabular-nums">{money(p.amount)}</span>
                      <span className="block text-sm text-ink/70 wrap-anywhere">
                        {fmtDate(p.paidOn)}
                        {p.note ? `, ${p.note}` : ""}
                      </span>
                    </span>
                    <form action={deleteDebtPayment.bind(null, id, p.id)} className="contents">
                      <SubmitButton variant="secondary" confirm={`Hapus pembayaran ${money(p.amount)}?`}>
                        Hapus
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {d.note && (
            <section>
              <h2 className="text-lg font-bold">Catatan</h2>
              <p className="mt-1 whitespace-pre-line wrap-anywhere">{d.note}</p>
            </section>
          )}
          {theirs && !d.settled && d.wa && <WaButton href={waLink(d.wa, remind)}>Ingatkan lewat WhatsApp</WaButton>}
        </div>
        <section className="self-start rounded-2xl bg-brand-50 p-5">
          <h2 className="text-lg font-bold">Ubah data</h2>
          <form action={updateDebt.bind(null, id)} className="mt-4 space-y-3">
            <DebtFields debt={d} direction={d.direction} />
            <SubmitButton variant="secondary">Simpan perubahan</SubmitButton>
          </form>
          <form action={deleteDebt.bind(null, id)} className="mt-3">
            <SubmitButton variant="danger" confirm={`Hapus catatan hutang ${d.person} beserta riwayatnya? Tidak bisa dibatalkan.`}>
              Hapus catatan
            </SubmitButton>
          </form>
        </section>
      </div>
    </>
  );
}