import Link from "next/link";
import { Flash } from "@/components/flash";
import { KIND_LABEL } from "@/components/order-table";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, PageHeader, Select, Tabs } from "@/components/ui";
import { EXPENSE_CATEGORY } from "@/db/schema";
import { agentExtrasBetween, expenseLabel, expensesBetween } from "@/lib/expenses";
import { orderHref, orderLines, profit, spentIdr, type OrderKind } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { monthRange, shiftMonth } from "@/lib/reports";
import { getSettings } from "@/lib/settings";
import { fmtDate, todayWib } from "@/lib/time";
import { addExpense, deleteExpense } from "./actions";

export const metadata = { title: "Laba" };

const rp = (n: number) => fmtMoney(n, "IDR");
const pct = (n: number | null) =>
  n == null ? "-" : `${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
const juta = (n: number) =>
  n ? `${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt` : "0";
const monthName = (ym: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", ...o }).format(new Date(`${ym}-15T00:00:00Z`));

/** One line of the sum: what comes in, what goes off, what is left. */
function Line({ label, note, value, minus, total }: { label: string; note?: string; value: number; minus?: boolean; total?: boolean }) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 py-2.5 ${total ? "border-t-2 border-navy text-lg font-bold" : "border-t border-ink/10 first:border-t-0"}`}
    >
      <dt className="min-w-0">
        {label}
        {note && <span className="block text-sm font-normal text-ink/65">{note}</span>}
      </dt>
      <dd className="shrink-0 whitespace-nowrap tabular-nums">
        {minus && value > 0 ? "- " : ""}
        {rp(value)}
      </dd>
    </div>
  );
}

export default async function ProfitPage({ searchParams }: PageProps<"/admin/laba">) {
  const sp = await searchParams;
  const { ym } = monthRange(typeof sp.bulan === "string" ? sp.bulan : undefined);
  const yearly = sp.periode === "tahun";
  const year = ym.slice(0, 4);

  const months = yearly
    ? Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`)
    : [-5, -4, -3, -2, -1, 0].map((back) => shiftMonth(ym, back));
  const day1 = (m: string) => `${m}-01`;
  const settings = await getSettings();
  const [allLines, allExpenses, allAgent] = await Promise.all([
    orderLines(settings),
    expensesBetween(day1(months[0]), day1(shiftMonth(months.at(-1)!, 1))),
    agentExtrasBetween(monthRange(months[0]).start, monthRange(months.at(-1)!).end),
  ]);
  const { rates } = settings;

  // Running costs = expenses typed in + what agents earned outside an order (bonus, pickup by hand).
  const perMonth = months.map((m) => {
    const r = monthRange(m);
    const lines = allLines.filter((l) => l.createdAt >= r.start && l.createdAt < r.end);
    const costs = allExpenses.filter((e) => e.spentOn.slice(0, 7) === m);
    const agent = allAgent.filter((e) => e.createdAt >= r.start && e.createdAt < r.end);
    return { ym: m, lines, costs, agent, ...profit(lines, spentIdr(costs, rates) + spentIdr(agent, rates)) };
  });
  const lines = yearly ? perMonth.flatMap((m) => m.lines) : perMonth.at(-1)!.lines;
  const costs = yearly ? allExpenses : perMonth.at(-1)!.costs;
  const agentRows = yearly ? allAgent : perMonth.at(-1)!.agent;
  const agentIdr = spentIdr(agentRows, rates);
  const typedIdr = spentIdr(costs, rates);
  const p = profit(lines, typedIdr + agentIdr);

  const kinds = (Object.keys(KIND_LABEL) as OrderKind[])
    .map((k) => ({ label: KIND_LABEL[k], ...profit(lines.filter((l) => l.kind === k), 0) }));
  const best = lines
    .filter((l) => l.marginIdr != null)
    .sort((a, b) => b.marginIdr! - a.marginIdr!)
    .slice(0, 5);
  const byCategory = EXPENSE_CATEGORY.map((c) => ({
    c,
    idr: spentIdr(costs.filter((e) => e.category === c), rates),
  }))
    .filter((x) => x.idr > 0)
    .sort((a, b) => b.idr - a.idr);

  // Bars grow up for profit and down for a loss, from one shared zero line.
  const up = Math.max(0, ...perMonth.map((m) => m.netIdr));
  const down = Math.max(0, ...perMonth.map((m) => -m.netIdr));
  const range = up + down || 1;

  const href = (m: string, y = yearly) => `/admin/laba?bulan=${m}${y ? "&periode=tahun" : ""}`;
  const step = yearly ? 12 : 1;
  const arrow = "grid h-11 w-11 place-items-center rounded-full text-2xl text-white hover:bg-white/15";
  const name = yearly ? `Tahun ${year}` : monthName(ym, { month: "long", year: "numeric" });

  return (
    <>
      <PageHeader
        title="Laba"
        note={
          <span className="-ml-3 inline-flex items-center">
            <Link href={href(shiftMonth(ym, -step))} className={arrow} aria-label={yearly ? "Tahun sebelumnya" : "Bulan sebelumnya"}>
              ‹
            </Link>
            <span className="min-w-40 text-center text-lg font-bold capitalize">{name}</span>
            <Link href={href(shiftMonth(ym, step))} className={arrow} aria-label={yearly ? "Tahun berikutnya" : "Bulan berikutnya"}>
              ›
            </Link>
          </span>
        }
        stats={[
          { label: p.netIdr < 0 ? "Rugi bersih" : "Laba bersih", value: rp(Math.abs(p.netIdr)), note: `${pct(p.marginPct)} dari pemasukan` },
          { label: "Untung order", value: rp(p.grossIdr), note: `${p.orders} order` },
          { label: "Biaya usaha", value: rp(p.expenseIdr), note: agentIdr ? `${costs.length} catatan + bonus agen` : `${costs.length} catatan`, href: "#biaya" },
          { label: "Laba balik", value: pct(p.returnPct), note: "dari semua uang yang keluar" },
        ]}
      />
      <Flash sp={sp} />
      <Tabs
        label="Periode"
        className="mb-6"
        items={[
          { href: href(ym, false), label: "Per bulan", active: !yearly },
          { href: href(ym, true), label: "Per tahun", active: yearly },
        ]}
      />

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-14">
        <div className="min-w-0 space-y-10">
          <section>
            <h2 className="text-lg font-bold lg:text-xl">Hitungan laba</h2>
            <dl className="mt-2 max-w-2xl">
              <Line label="Penjualan" note={`${p.orders} order tiket, VOA, dan visa student`} value={p.salesIdr} />
              {p.keptIdr !== 0 && <Line label="Sisa uang order batal" value={p.keptIdr} />}
              <Line
              label="Harga modal"
              note={
                p.pickupIdr > 0
                  ? `Tiket, VOA, dan potongan supplier, termasuk jemput tim ${fmtMoney(p.pickupIdr, "IDR")}`
                  : "Tiket, VOA, dan potongan supplier"
              }
              value={p.costIdr}
              minus
            />
              <Line label="Komisi agen" value={p.commissionIdr} minus />
              <Line label="Potongan poin customer" value={p.pointsIdr} minus />
              <Line label="Untung order" value={p.grossIdr} total />
              <Line label="Biaya usaha" note="Yang dicatat di halaman ini" value={typedIdr} minus />
              {agentIdr !== 0 && (
                <Line
                  label="Bonus dan jemput agen di luar order"
                  note="Bonus level, jemput yang dicatat manual, koreksi saldo agen"
                  value={agentIdr}
                  minus
                />
              )}
              <Line label={p.netIdr < 0 ? "Rugi bersih" : "Laba bersih"} value={p.netIdr} total />
            </dl>
            {p.returnPct != null && p.netIdr !== 0 && (
              <p className="mt-3 max-w-prose text-ink/80">
                Tiap Rp100.000 yang keluar untuk modal, komisi, dan biaya{" "}
                {p.netIdr > 0 ? "balik dengan laba" : "rugi"}{" "}
                <strong className="whitespace-nowrap">{rp(Math.round(Math.abs(p.returnPct) * 1000))}</strong>.
              </p>
            )}
            {p.skipped.orders > 0 && (
              <p className="mt-3 max-w-prose rounded-xl bg-brand-100 px-4 py-3 text-sm">
                <strong>
                  {p.skipped.orders} order senilai {rp(p.skipped.salesIdr)} belum masuk hitungan
                </strong>{" "}
                karena modalnya belum ada
                {p.skipped.student > 0 ? `, termasuk ${p.skipped.student} visa student` : ""}. Isi harga modal di
                halaman tiket atau visa student-nya, atau modal VOA di{" "}
                <Link href="/admin/kas" className="font-semibold underline underline-offset-4">
                  Kas
                </Link>
                .
              </p>
            )}
          </section>

          <section>
            <h2 className="text-lg font-bold lg:text-xl">
              Laba bersih {yearly ? `tiap bulan ${year}` : "6 bulan terakhir"}
            </h2>
            <ol className={`mt-4 grid items-stretch gap-1 sm:gap-4 ${yearly ? "grid-cols-12" : "grid-cols-6"}`}>
              {perMonth.map((m) => {
                const on = !yearly && m.ym === ym;
                return (
                  <li key={m.ym} className="min-w-0">
                    <Link
                      href={href(m.ym, false)}
                      aria-current={on ? "true" : undefined}
                      aria-label={`${monthName(m.ym, { month: "long", year: "numeric" })}: ${rp(m.netIdr)}`}
                      className="group block text-center"
                    >
                      <span
                        className={`block truncate text-xs tabular-nums sm:text-sm ${yearly ? "max-lg:hidden" : ""} ${on ? "font-bold" : "text-ink/70"}`}
                      >
                        {juta(m.netIdr)}
                      </span>
                      <span className="mt-1 block h-36 lg:h-44">
                        <span className="flex items-end border-b border-ink/40" style={{ height: `${(up / range) * 100}%` }}>
                          <span
                            className={`mx-auto block w-full max-w-24 rounded-t-[4px] ${on ? "bg-brand-700" : "bg-brand-300 group-hover:bg-brand-400"}`}
                            style={{ height: up ? `${(Math.max(0, m.netIdr) / up) * 100}%` : 0 }}
                          />
                        </span>
                        <span className="block" style={{ height: `${(down / range) * 100}%` }}>
                          <span
                            className="mx-auto block w-full max-w-24 rounded-b-[4px] bg-navy"
                            style={{ height: down ? `${(Math.max(0, -m.netIdr) / down) * 100}%` : 0 }}
                          />
                        </span>
                      </span>
                      <span className={`mt-2 block text-xs capitalize sm:text-sm ${on ? "font-bold" : ""}`}>
                        {monthName(m.ym, { month: yearly ? "narrow" : "short" })}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
            {down > 0 && <p className="mt-2 text-sm text-ink/65">Batang biru tua ke bawah berarti rugi.</p>}
          </section>

          <section>
            <h2 className="text-lg font-bold lg:text-xl">Untung per layanan</h2>
            <ul className="mt-1 max-w-2xl divide-y divide-ink/10">
              {kinds.map((k) => (
                <li key={k.label} className="flex items-baseline justify-between gap-4 py-3">
                  <span>
                    <span className="block font-semibold">{k.label}</span>
                    <span className="block text-sm text-ink/70">
                      {k.orders} order, pemasukan {rp(k.incomeIdr)}
                    </span>
                  </span>
                  <span className="text-right tabular-nums">
                    <span className="block font-bold">{rp(k.grossIdr)}</span>
                    <span className="block text-sm text-ink/70">{pct(k.marginPct)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {best.length > 0 && (
            <section>
              <h2 className="text-lg font-bold lg:text-xl">Order paling untung</h2>
              <ul className="mt-1 max-w-2xl divide-y divide-ink/10">
                {best.map((l) => (
                  <li key={`${l.kind}${l.id}`}>
                    <Link href={orderHref(l)} className="flex items-baseline justify-between gap-4 py-3 hover:text-brand-700">
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{l.customer}</span>
                        <span className="block truncate text-sm text-ink/70">
                          {KIND_LABEL[l.kind]}, {l.code}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold tabular-nums">{rp(l.marginIdr!)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-8">
          <section className="rounded-2xl bg-brand-50 p-5">
            <h2 className="text-lg font-bold">Catat biaya usaha</h2>
            <form action={addExpense.bind(null, ym)} className="mt-4 space-y-3">
              <Field label="Jenis biaya">
                <Select name="category" defaultValue="iklan">
                  {EXPENSE_CATEGORY.map((c) => (
                    <option key={c} value={c}>
                      {expenseLabel[c]}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
                <Field label="Nominal">
                  <Input name="amount" inputMode="decimal" required autoComplete="off" />
                </Field>
                <Field label="Mata uang">
                  <Select name="currency" defaultValue="IDR">
                    <option value="IDR">Rp</option>
                    <option value="USD">US$</option>
                    <option value="EGP">LE</option>
                  </Select>
                </Field>
              </div>
              <Field label="Tanggal">
                <Input name="spentOn" type="date" max={todayWib()} defaultValue={todayWib()} />
              </Field>
              <Field label="Catatan (opsional)">
                <Input name="note" maxLength={500} />
              </Field>
              <SubmitButton>Simpan biaya</SubmitButton>
            </form>
            <p className="mt-4 text-sm text-ink/70">
              Jangan masukkan harga modal tiket, modal VOA, komisi agen, atau top up supplier. Semua itu sudah
              dihitung dari order.
            </p>
          </section>

          <section id="biaya" className="scroll-mt-20">
            <h2 className="text-lg font-bold capitalize">Biaya {name}</h2>
            {costs.length === 0 ? (
              <p className="mt-2 text-ink/70">Belum ada biaya dicatat.</p>
            ) : (
              <>
                {byCategory.length > 1 && (
                  <ul className="mt-2 space-y-1 border-b border-ink/15 pb-3 text-sm">
                    {byCategory.map((x) => (
                      <li key={x.c} className="flex justify-between gap-4">
                        <span>{expenseLabel[x.c]}</span>
                        <span className="font-semibold tabular-nums">{rp(x.idr)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <ul className="divide-y divide-ink/10">
                  {costs.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-3">
                      <span className="min-w-0">
                        <span className="block font-semibold tabular-nums">{fmtMoney(e.amount, e.currency)}</span>
                        <span className="block text-sm text-ink/70 wrap-anywhere">
                          {expenseLabel[e.category]}, {fmtDate(e.spentOn)}
                          {e.note ? `. ${e.note}` : ""}
                        </span>
                      </span>
                      <form action={deleteExpense.bind(null, e.id, ym)} className="contents">
                        <SubmitButton variant="secondary" confirm={`Hapus biaya ${fmtMoney(e.amount, e.currency)}?`}>
                          Hapus
                        </SubmitButton>
                      </form>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}