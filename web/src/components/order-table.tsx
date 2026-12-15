import Link from "next/link";
import type { VoaStatus } from "@/db/schema";
import { isOwed, orderHref, totals, type OrderLine } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { bookingStatusMeta, studentVisaStatusMeta, voaMeta } from "@/lib/status";
import { fmtDate } from "@/lib/time";
import { Badge, Empty } from "./ui";

export const KIND_LABEL = { tiket: "Tiket", voa: "VOA", student: "Visa student" } as const;

export function statusMeta(l: Pick<OrderLine, "kind" | "status" | "payPlan">) {
  if (l.kind === "voa") return voaMeta({ status: l.status as VoaStatus, payPlan: l.payPlan ?? "dp" });
  const all = l.kind === "tiket" ? bookingStatusMeta : studentVisaStatusMeta;
  return (all as Record<string, { label: string; tone: Parameters<typeof Badge>[0]["tone"] }>)[l.status];
}

const rp = (n: number) => fmtMoney(n, "IDR");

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
    <dl className="grid grid-cols-3 gap-x-4 gap-y-3 border-t border-ink/15 py-3 text-sm lg:mb-4 lg:border-b lg:gap-x-5">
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
  const due = lines.reduce((n, l) => n + l.dueIdr, 0);
  const billed = lines.filter((l) => l.total != null).reduce((n, l) => n + l.totalIdr, 0);
  const th = "px-2.5 pb-3 text-xs font-semibold text-ink/60 xl:px-4";
  const td = "px-2.5 py-4 xl:px-4";
  const num = `${td} whitespace-nowrap text-right tabular-nums`;
  const sub = "mt-0.5 block text-xs font-normal text-ink/60";
  const foreign = (l: OrderLine, n: number | null) =>
    l.currency !== "IDR" && n != null ? <span className={sub}>{fmtMoney(n, l.currency)}</span> : null;
  return (
    <>
      <div className="hidden lg:block">
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[9.5rem] xl:w-44" />
            <col />
            <col className="w-[8.5rem] xl:w-40" />
            <col className="w-[8.5rem] xl:w-40" />
            <col className="w-[8.5rem] xl:w-40" />
          </colgroup>
          <thead>
            <tr className="text-left">
              <th className={`${th} pl-0`}>Order</th>
              <th className={th}>{showCustomer ? "Customer" : "Rincian"}</th>
              <th className={`${th} text-right`}>Tagihan</th>
              <th className={`${th} text-right`}>Sisa</th>
              <th className={`${th} pr-0 text-right`}>Margin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10 border-y border-ink/15">
            {lines.map((l) => {
              const owed = isOwed(l);
              const noPrice = l.total == null;
              const cancelled = l.status === "batal";
              return (
                <tr key={`${l.kind}${l.id}`} className="group align-top transition-colors hover:bg-brand-50">
                  <td className={`${td} whitespace-nowrap pl-0`}>
                    <Link href={orderHref(l)} className="font-semibold text-navy underline-offset-4 group-hover:underline">
                      {l.code}
                    </Link>
                    <span className={sub}>
                      {KIND_LABEL[l.kind]} · {fmtDate(l.createdAt)}
                    </span>
                  </td>
                  <td className={td}>
                    {showCustomer && (
                      <Link href={`/admin/customer/${l.customerId}`} className="block truncate font-semibold hover:text-brand-700">
                        {l.customer}
                      </Link>
                    )}
                    <span className={`${sub} truncate`}>{l.detail}</span>
                    <span className="mt-2 block">
                      <Badge tone={statusMeta(l).tone}>{statusMeta(l).label}</Badge>
                    </span>
                  </td>
                  {noPrice ? (
                    <td className={`${td} text-right text-ink/60`} colSpan={3}>
                      Harga belum diisi
                    </td>
                  ) : (
                    <>
                      <td className={num}>
                        <span className="font-semibold">{rp(l.totalIdr)}</span>
                        {foreign(l, l.total)}
                      </td>
                      <td className={num}>
                        {cancelled ? (
                          <span className="text-ink/60">Batal</span>
                        ) : l.over ? (
                          <span className="font-semibold">Lebih {fmtMoney(l.over, l.currency)}</span>
                        ) : owed ? (
                          <>
                            <span className="font-bold text-navy">{rp(l.dueIdr)}</span>
                            {foreign(l, l.due)}
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-ink/60">
                            <span aria-hidden className="size-1.5 rounded-full bg-brand-500" />
                            Lunas
                          </span>
                        )}
                      </td>
                      <td className={`${num} pr-0`}>
                        {l.kind === "student" ? (
                          <span className="text-ink/60">Tidak dihitung</span>
                        ) : l.marginIdr == null ? (
                          <span className="text-ink/60">Modal belum diisi</span>
                        ) : (
                          <>
                            <span className={`font-semibold ${l.marginIdr < 0 ? "text-navy" : ""}`}>
                              {l.marginIdr < 0 ? "−" : ""}
                              {rp(Math.abs(l.marginIdr))}
                            </span>
                            <span className={sub}>modal {rp(l.costIdr ?? 0)}</span>
                            {l.commissionIdr > 0 && <span className={sub}>komisi {rp(l.commissionIdr)}</span>}
                          </>
                        )}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="align-top">
              <td className={`${td} pl-0 font-bold`} colSpan={2}>
                {lines.length} order
                <span className={sub}>disetarakan ke Rupiah</span>
              </td>
              <td className={`${num} font-bold`}>{rp(billed)}</td>
              <td className={`${num} font-bold`}>{due ? rp(due) : "Semua lunas"}</td>
              <td className={`${num} pr-0 font-bold`}>
                {rp(sum.marginIdr)}
                <span className={sub}>modal {rp(sum.costIdr)}</span>
              </td>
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
                <span className="block text-sm text-ink/65">
                  {KIND_LABEL[l.kind]}, {l.detail}
                </span>
                <span className="mt-1 block">
                  <Badge tone={statusMeta(l).tone}>{statusMeta(l).label}</Badge>
                </span>
              </span>
              <span className="shrink-0 text-right text-sm tabular-nums">
                {l.total == null ? (
                  <span className="block text-ink/60">harga belum diisi</span>
                ) : (
                  <>
                    <span className="block font-bold">{rp(l.totalIdr)}</span>
                    <span className={`block ${isOwed(l) ? "font-semibold text-navy" : "text-ink/60"}`}>
                      {l.status === "batal" ? "batal" : l.due === 0 ? "lunas" : `sisa ${rp(l.dueIdr)}`}
                    </span>
                    {l.currency !== "IDR" && (
                      <span className="block text-xs text-ink/60">{fmtMoney(l.total, l.currency)}</span>
                    )}
                  </>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
