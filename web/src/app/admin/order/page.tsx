import { OrderTable } from "@/components/order-table";
import { PageHeader } from "@/components/ui";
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
  const seg = (active: boolean) =>
    `flex min-h-10 shrink-0 items-center rounded-full px-3 text-sm sm:px-4 font-semibold transition-colors ${
      active ? "bg-navy text-white" : "text-ink/70 hover:bg-white hover:text-ink"
    }`;

  return (
    <>
      <PageHeader
        title="Buku order"
        stats={[
          { label: "Penjualan", value: fmtMoney(sum.salesIdr, "IDR"), note: `${sum.orders} order jadi` },
          {
            label: "Margin tiket + VOA",
            value: fmtMoney(sum.marginIdr, "IDR"),
            note: sum.missingCost ? `${sum.missingCost} order tanpa harga modal` : "setelah komisi dan poin",
          },
          { label: "Komisi agen", value: fmtMoney(sum.commissionIdr, "IDR") },
          { label: "Belum dibayar", value: fmtMoney(sum.owedIdr, "IDR"), note: `${sum.owedOrders} order` },
        ]}
      />
      <div className="mb-5 flex flex-col gap-2 lg:mb-6 xl:flex-row xl:items-center xl:justify-between">
        <nav aria-label="Jenis order" className="flex gap-1 self-start rounded-full bg-brand-50 p-1">
          {KINDS.map((k) => (
            <a key={k.id} href={href({ jenis: k.id })} aria-current={k.id === kind ? "page" : undefined} className={seg(k.id === kind)}>
              {k.label}
            </a>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-full bg-brand-50 p-1">
            {periods.map((p) => (
              <a key={p.label} href={href({ bulan: p.value })} aria-current={month === p.value ? "true" : undefined} className={seg(month === p.value)}>
                {p.label}
              </a>
            ))}
          </div>
          <a
            href={href({ bayar: owedOnly ? null : "belum" })}
            aria-current={owedOnly ? "true" : undefined}
            className={`flex min-h-12 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${
              owedOnly ? "bg-navy text-white" : "bg-brand-50 text-ink/70 hover:bg-brand-100 hover:text-ink"
            }`}
          >
            <span
              aria-hidden
              className={`size-2 rounded-full ${owedOnly ? "bg-brand-300" : "bg-ink/30"}`}
            />
            Belum dibayar
          </a>
        </div>
      </div>
      <OrderTable lines={lines} />
      <p className="mt-4 text-xs text-ink/60">
        Semua angka disetarakan ke Rupiah dengan kurs di halaman Kas, nominal asli dollar tertulis di bawahnya.
        Modal VOA per orang diisi di Kas atau di ordernya, modal visa student di halaman ordernya.
      </p>
    </>
  );
}
