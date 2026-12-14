import Link from "next/link";
import { isOwed, orderHref, totals, type OrderLine } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { bookingStatusMeta, studentVisaStatusMeta, voaStatusMeta } from "@/lib/status";
import { fmtDate } from "@/lib/time";
import { Badge, Empty } from "./ui";

export const KIND_LABEL = { tiket: "Tiket", voa: "VOA", student: "Visa student" } as const;

export function statusMeta(l: Pick<OrderLine, "kind" | "status">) {
  const all = l.kind === "tiket" ? bookingStatusMeta : l.kind === "voa" ? voaStatusMeta : studentVisaStatusMeta;
  return (all as Record<string, { label: string; tone: Parameters<typeof Badge>[0]["tone"] }>)[l.status];
}

const rp = (n: number) => fmtMoney(n, "IDR");

/** A row of key figures, ruled like the rest of the app. */
export function StatStrip({ items }: { items: { label: string; value: string; note?: string; href?: string }[] }) {
  return (
    <ul className="my-5 grid grid-cols-2 gap-x-5 gap-y-4 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] lg:gap-x-8">
      {items.map((k) => {
        const body = (
          <>
            <span className="block text-sm text-ink/70">{k.label}</span>
            <span className="mt-0.5 block text-xl font-bold tabular-nums">{k.value}</span>
            {k.note && <span className="block text-xs text-ink/60">{k.note}</span>}
          </>
        );
        return (
          <li key={k.label} className="border-t border-ink/20 pt-2.5">
            {k.href ? (
              <Link href={k.href} className="block hover:text-brand-700">
                {body}
              </Link>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The money of one order, shown on its detail page. */
export function OrderMoney({ line: l }: { line: OrderLine }) {
  const items = [
    { label: "Tagihan", value: fmtMoney(l.total, l.currency) },
    { label: "Dibayar", value: fmtMoney(l.paid, l.currency) },
    l.over
      ? { label: "Lebih bayar", value: fmtMoney(l.over, l.currency) }
      : { label: "Sisa", value: fmtMoney(l.due, l.currency) },
  ];
  if (l.kind !== "student") {
    items.push(
      { label: "Modal", value: l.costIdr == null ? "belum diisi" : rp(l.costIdr) },
      { label: "Komisi agen", value: rp(l.commissionIdr) },
      { label: "Margin", value: l.marginIdr == null ? "-" : rp(l.marginIdr) },
    );
  }
  return (
    <dl className="mb-4 grid grid-cols-3 gap-x-5 gap-y-3 border-y border-ink/15 py-3 text-sm">
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-xs text-ink/60">{i.label}</dt>
          <dd className="font-bold tabular-nums">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Orders with their money: a ledger table on desktop, a plain list on phones. */
export function OrderTable({ lines, showCustomer = true }: { lines: OrderLine[]; showCustomer?: boolean }) {
  if (lines.length === 0) return <Empty>Tidak ada order di sini.</Empty>;
  const sum = totals(lines);
  const paid = lines.reduce((n, l) => n + l.paidIdr, 0);
  const due = lines.reduce((n, l) => n + l.dueIdr, 0);
  const th = "px-1.5 py-2.5 font-medium";
  const num = "whitespace-nowrap px-1.5 py-2.5 text-right tabular-nums";
  return (
    <>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full text-[0.8125rem]">
          <thead>
            <tr className="border-b border-ink/40 text-left text-ink/70">
              <th className={th}>Order</th>
              <th className={th}>{showCustomer ? "Customer" : "Rincian"}</th>
              <th className={th}>Status</th>
              <th className={`${th} text-right`}>Tagihan</th>
              <th className={`${th} text-right`}>Dibayar</th>
              <th className={`${th} text-right`}>Sisa</th>
              <th className={`${th} text-right`}>Modal</th>
              <th className={`${th} text-right`}>Komisi</th>
              <th className={`${th} text-right`}>Margin</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={`${l.kind}${l.id}`} className="group border-b border-ink/15 align-top hover:bg-brand-100/40">
                <td className="whitespace-nowrap px-1.5 py-2.5">
                  <Link href={orderHref(l)} className="font-medium text-brand-700 group-hover:underline">
                    {l.code}
                  </Link>
                  <span className="block text-xs text-ink/60">
                    {KIND_LABEL[l.kind]}, {fmtDate(l.createdAt)}
                  </span>
                </td>
                <td className="w-full max-w-0 px-1.5 py-2.5">
                  {showCustomer && (
                    <Link href={`/admin/customer/${l.customerId}`} className="block truncate font-medium hover:text-brand-700">
                      {l.customer}
                    </Link>
                  )}
                  <span className="block truncate text-xs text-ink/65">{l.detail}</span>
                </td>
                <td className="px-1.5 py-2.5">
                  <Badge tone={statusMeta(l).tone}>{statusMeta(l).label}</Badge>
                </td>
                <td className={num}>{fmtMoney(l.total, l.currency)}</td>
                <td className={num}>{fmtMoney(l.paid, l.currency)}</td>
                <td className={`${num} ${isOwed(l) ? "font-bold" : "text-ink/60"}`}>
                  {l.over ? `+${fmtMoney(l.over, l.currency)}` : fmtMoney(l.due, l.currency)}
                </td>
                <td className={num}>{l.costIdr == null ? "-" : rp(l.costIdr)}</td>
                <td className={num}>{l.commissionIdr ? rp(l.commissionIdr) : "-"}</td>
                <td className={`${num} font-medium`}>{l.marginIdr == null ? "-" : rp(l.marginIdr)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-b border-ink/40 font-bold">
              <td className="px-1.5 py-3" colSpan={3}>
                Total {lines.length} order (setara Rupiah)
              </td>
              <td className={num}>{rp(lines.reduce((n, l) => n + l.totalIdr, 0))}</td>
              <td className={num}>{rp(paid)}</td>
              <td className={num}>{rp(due)}</td>
              <td className={num}>{rp(sum.costIdr)}</td>
              <td className={num}>{rp(sum.commissionIdr)}</td>
              <td className={num}>{rp(sum.marginIdr)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <ul className="divide-y divide-ink/15 border-y border-ink/15 lg:hidden">
        {lines.map((l) => (
          <li key={`${l.kind}${l.id}`}>
            <Link href={orderHref(l)} className="flex items-start justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{showCustomer ? l.customer : l.code}</span>
                <span className="block truncate text-sm text-ink/65">
                  {KIND_LABEL[l.kind]}, {l.detail}
                </span>
                <span className="mt-1 block">
                  <Badge tone={statusMeta(l).tone}>{statusMeta(l).label}</Badge>
                </span>
              </span>
              <span className="shrink-0 text-right text-sm tabular-nums">
                <span className="block font-bold">{fmtMoney(l.total, l.currency)}</span>
                <span className={`block ${isOwed(l) ? "font-semibold" : "text-ink/60"}`}>
                  {l.status === "batal" ? "batal" : l.due === 0 ? "lunas" : `sisa ${fmtMoney(l.due, l.currency)}`}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
