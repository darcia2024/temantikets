import Link from "next/link";
import { Monogram } from "@/components/admin-list";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import { Empty, PageHeader, Tabs } from "@/components/ui";
import type { DebtDirection } from "@/db/schema";
import { debtLines, dueText, openIdr, type DebtLine } from "@/lib/debts";
import { orderLines, totals } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/time";
import { createDebt } from "./actions";
import { DebtFields } from "./debt-fields";

export const metadata = { title: "Hutang" };

const rp = (n: number) => fmtMoney(n, "IDR");

function DebtRow({ d }: { d: DebtLine }) {
  const due = dueText(d.late);
  const urgent = d.late != null && d.late >= 0;
  return (
    <li>
      <Link
        href={`/admin/hutang/${d.id}`}
        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 py-4 transition-colors lg:-mx-3 lg:px-3 lg:hover:bg-brand-50"
      >
        <Monogram name={d.person} />
        <span className="min-w-0">
          <span className="block truncate text-base font-semibold">{d.person}</span>
          <span className={`block text-sm ${urgent ? "font-semibold text-brand-700" : "text-ink/70"}`}>
            {d.settled ? "Lunas" : (due ?? "Tanpa jatuh tempo")}
          </span>
          {d.note && <span className="block truncate text-sm text-ink/65">{d.note.split("\n")[0]}</span>}
        </span>
        <span className="text-right tabular-nums">
          <span className="block text-lg font-bold">{fmtMoney(d.settled ? d.amount : d.left, d.currency)}</span>
          <span className="block text-xs text-ink/65">
            {d.settled
              ? `sejak ${fmtDate(d.startedOn)}`
              : d.paid > 0
                ? `dari ${fmtMoney(d.amount, d.currency)}`
                : "belum dicicil"}
          </span>
        </span>
      </Link>
    </li>
  );
}

export default async function DebtsPage({ searchParams }: PageProps<"/admin/hutang">) {
  const sp = await searchParams;
  const direction: DebtDirection = sp.arah === "hutang" ? "hutang" : "piutang";
  const [settings, debts] = await Promise.all([getSettings(), debtLines()]);
  const orders = totals(await orderLines(settings));
  const of = (dir: DebtDirection) => debts.filter((d) => d.direction === dir && !d.settled);
  const open = of(direction);
  const settled = debts.filter((d) => d.direction === direction && d.settled);
  const theirs = openIdr(debts, "piutang", settings.rates);
  const mine = openIdr(debts, "hutang", settings.rates);
  const late = debts.filter((d) => d.late != null && d.late > 0).length;

  return (
    <>
      <PageHeader
        title="Hutang"
        note={late ? `${late} hutang sudah lewat jatuh tempo.` : "Tidak ada yang lewat jatuh tempo."}
        stats={[
          { label: "Orang hutang ke gue", value: rp(theirs), note: `${of("piutang").length} catatan` },
          { label: "Gue hutang", value: rp(mine), note: `${of("hutang").length} catatan` },
          { label: "Selisih", value: rp(theirs - mine), note: theirs === mine ? undefined : theirs > mine ? "lebih banyak yang hutang ke gue" : "lebih banyak hutang gue" },
          { label: "Tagihan order", value: rp(orders.owedIdr), note: `${orders.owedOrders} order, di luar daftar ini`, href: "/admin/order" },
        ]}
      />
      <Flash sp={sp} />
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-14">
        <section className="min-w-0">
          <Tabs
            label="Arah hutang"
            items={[
              { href: "/admin/hutang", label: `Hutang ke gue (${of("piutang").length})`, active: direction === "piutang" },
              { href: "/admin/hutang?arah=hutang", label: `Gue hutang (${of("hutang").length})`, active: direction === "hutang" },
            ]}
          />
          {open.length === 0 ? (
            <p className="py-4 text-ink/70">
              {direction === "piutang" ? "Tidak ada orang yang masih berhutang ke lo." : "Lo tidak punya hutang. Alhamdulillah."}
            </p>
          ) : (
            <ul className="divide-y divide-ink/10">
              {open.map((d) => (
                <DebtRow key={d.id} d={d} />
              ))}
            </ul>
          )}
          {settled.length > 0 && (
            <details className="mt-4 border-t border-ink/15 pt-2">
              <summary className="cursor-pointer py-2 font-semibold">Sudah lunas ({settled.length})</summary>
              <ul className="divide-y divide-ink/10">
                {settled.map((d) => (
                  <DebtRow key={d.id} d={d} />
                ))}
              </ul>
            </details>
          )}
          {debts.length === 0 && <Empty>Belum ada catatan. Isi formulir untuk mencatat hutang pertama.</Empty>}
        </section>
        <section className="self-start rounded-2xl bg-brand-50 p-5">
          <h2 className="text-lg font-bold">Catat hutang</h2>
          <form action={createDebt} className="mt-4 space-y-3">
            <DebtFields direction={direction} />
            <SubmitButton>Simpan hutang</SubmitButton>
          </form>
          <p className="mt-4 text-sm text-ink/70">
            Untuk pinjaman di luar order. Tagihan tiket, VOA, dan visa sudah dihitung sendiri di Buku order, jadi
            jangan dicatat lagi di sini. Hutang tidak mengubah laba.
          </p>
        </section>
      </div>
    </>
  );
}