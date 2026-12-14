import { OrderTable, StatStrip } from "@/components/order-table";
import { PageHeader, Tabs } from "@/components/ui";
import { isOwed, orderLines, totals, type OrderKind } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { monthRange, shiftMonth } from "@/lib/reports";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Buku order" };

const KINDS = [
  { id: "semua", label: "Semua" },
  { id: "tiket", label: "Tiket" },
  { id: "voa", label: "VOA" },
  { id: "student", label: "Visa student" },
] as const;

export default async function OrderBookPage({ searchParams }: PageProps<"/admin/order">) {
  const sp = await searchParams;
  const kind = KINDS.find((k) => k.id === sp.jenis)?.id ?? "semua";
  const owedOnly = sp.bayar === "belum";
  const month = typeof sp.bulan === "string" && /^\d{4}-\d{2}$/.test(sp.bulan) ? sp.bulan : null;

  const settings = await getSettings();
  let lines = await orderLines(settings);
  if (kind !== "semua") lines = lines.filter((l) => l.kind === (kind as OrderKind));
  if (owedOnly) lines = lines.filter(isOwed);
  if (month) {
    const { start, end } = monthRange(month);
    lines = lines.filter((l) => l.createdAt >= start && l.createdAt < end);
  }
  const sum = totals(lines);

  const href = (patch: { jenis?: string; bayar?: string | null; bulan?: string | null }) => {
    const q = new URLSearchParams();
    const jenis = patch.jenis ?? kind;
    const bayar = patch.bayar === undefined ? (owedOnly ? "belum" : null) : patch.bayar;
    const bulan = patch.bulan === undefined ? month : patch.bulan;
    if (jenis !== "semua") q.set("jenis", jenis);
    if (bayar) q.set("bayar", bayar);
    if (bulan) q.set("bulan", bulan);
    return `/admin/order${q.size ? `?${q}` : ""}`;
  };
  const thisMonth = monthRange(undefined).ym;
  const periods = [
    { label: "Semua waktu", value: null },
    { label: "Bulan ini", value: thisMonth },
    { label: "Bulan lalu", value: shiftMonth(thisMonth, -1) },
  ];
  const chip = (active: boolean) =>
    `rounded-full px-3.5 py-2 text-sm font-medium ${active ? "bg-brand-300 text-navy" : "ring-1 ring-ink/20 hover:bg-brand-100"}`;

  return (
    <>
      <PageHeader title="Buku order" />
      <Tabs
        label="Jenis order"
        items={KINDS.map((k) => ({ href: href({ jenis: k.id }), label: k.label, active: k.id === kind }))}
      />
      <div className="flex flex-wrap gap-2 py-3">
        {periods.map((p) => (
          <a key={p.label} href={href({ bulan: p.value })} className={chip(month === p.value)}>
            {p.label}
          </a>
        ))}
        <a href={href({ bayar: owedOnly ? null : "belum" })} className={chip(owedOnly)} aria-current={owedOnly ? "true" : undefined}>
          Belum dibayar saja
        </a>
      </div>
      <StatStrip
        items={[
          { label: "Penjualan", value: fmtMoney(sum.salesIdr, "IDR"), note: `${sum.orders} order jadi` },
          {
            label: "Margin tiket + VOA",
            value: fmtMoney(sum.marginIdr, "IDR"),
            note: sum.missingCost ? `${sum.missingCost} order tanpa harga modal` : "sudah dipotong komisi dan poin",
          },
          { label: "Komisi agen", value: fmtMoney(sum.commissionIdr, "IDR") },
          { label: "Belum dibayar", value: fmtMoney(sum.owedIdr, "IDR"), note: `${sum.owedOrders} order` },
        ]}
      />
      <OrderTable lines={lines} />
      <p className="mt-3 text-xs text-ink/60">
        Mata uang lain disetarakan dengan kurs di halaman Kas. Modal VOA per orang juga diisi di sana. Margin
        visa student tidak dihitung.
      </p>
    </>
  );
}
