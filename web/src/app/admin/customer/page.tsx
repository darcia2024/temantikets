import Link from "next/link";
import { and, count, desc, eq, gte, ilike, inArray, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Monogram } from "@/components/admin-list";
import { Flash } from "@/components/flash";
import { btn, Empty, Input, PageHeader, Tabs } from "@/components/ui";
import { isOwed, orderLines } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { displayWa } from "@/lib/phone";
import { monthRange } from "@/lib/reports";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/time";

export const metadata = { title: "Customer" };

const FILTERS = [
  { id: "semua", label: "Semua" },
  { id: "order", label: "Pernah order" },
  { id: "belum", label: "Punya tagihan" },
  { id: "agen", label: "Agen" },
] as const;

type GainRow = { margin: number; counted: number; missing: number };

const money = (n: number) => (n < 0 ? `−${fmtMoney(-n, "IDR")}` : fmtMoney(n, "IDR"));

/** Desktop column: the profit, then what it is made of. */
function Gain({ g }: { g: GainRow | undefined }) {
  if (!g || (!g.counted && !g.missing)) {
    return <span className="block text-ink/55">-</span>;
  }
  return (
    <>
      <span className="block font-semibold tabular-nums">
        {g.counted
          ? `${g.margin < 0 ? "Rugi" : "Untung"} ${fmtMoney(Math.abs(g.margin), "IDR")}`
          : "Belum terhitung"}
      </span>
      <span className="block truncate text-xs text-ink/65">
        {g.missing
          ? `${g.missing} order belum ada modal`
          : `dari ${g.counted} order`}
      </span>
    </>
  );
}

/** Phone: one short line under the total. */
function GainShort({ g }: { g: GainRow | undefined }) {
  if (!g || !g.counted) return null;
  return (
    <span className="text-ink/70">
      {g.margin < 0 ? "Rugi" : "Untung"} {fmtMoney(Math.abs(g.margin), "IDR")}
    </span>
  );
}

export default async function CustomersPage({
  searchParams,
}: PageProps<"/admin/customer">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const filter = FILTERS.find((f) => f.id === sp.lihat)?.id ?? "semua";
  const db = await getDb();
  const digits = q.replace(/\D/g, "");

  // What each customer has ordered, from the same ledger as the order book.
  // Profit counts the same way as the Laba page: only orders whose cost is known,
  // and a cancelled order keeps what was not refunded.
  const gain = new Map<number, { margin: number; counted: number; missing: number }>();
  const buys = new Map<number, { n: number; spent: number; due: number; last: Date }>();
  for (const l of await orderLines(await getSettings())) {
    const g = gain.get(l.customerId) ?? { margin: 0, counted: 0, missing: 0 };
    if (l.marginIdr != null) {
      g.margin += l.marginIdr;
      g.counted += 1;
    } else if (l.sale && l.status !== "batal") g.missing += 1;
    gain.set(l.customerId, g);
    if (l.status === "batal") continue;
    const c = buys.get(l.customerId) ?? { n: 0, spent: 0, due: 0, last: l.createdAt };
    c.n += 1;
    if (l.sale) c.spent += l.totalIdr;
    if (isOwed(l)) c.due += l.dueIdr;
    if (l.createdAt > c.last) c.last = l.createdAt;
    buys.set(l.customerId, c);
  }
  const ordered = [...buys.keys()];
  const owing = ordered.filter((id) => buys.get(id)!.due > 0);

  const [rows, [total], [fresh], [agents]] = await Promise.all([
    db
      .select()
      .from(schema.customers)
      .where(
        and(
          q
            ? or(
                ilike(schema.customers.name, `%${q}%`),
                digits.length >= 4
                  ? ilike(schema.customers.wa, `%${digits.replace(/^0/, "")}%`)
                  : undefined,
              )
            : undefined,
          filter === "order" ? inArray(schema.customers.id, ordered) : undefined,
          filter === "belum" ? inArray(schema.customers.id, owing) : undefined,
          filter === "agen" ? eq(schema.customers.agentStatus, "aktif") : undefined,
        ),
      )
      .orderBy(desc(schema.customers.createdAt))
      .limit(100),
    db.select({ n: count() }).from(schema.customers),
    db
      .select({ n: count() })
      .from(schema.customers)
      .where(gte(schema.customers.createdAt, monthRange(undefined).start)),
    db
      .select({ n: count() })
      .from(schema.customers)
      .where(eq(schema.customers.agentStatus, "aktif")),
  ]);
  // Customers who came in through an agent: show whose.
  const refIds = [...new Set(rows.map((c) => c.referredById).filter((x): x is number => x != null))];
  const agentOf = new Map(
    (refIds.length
      ? await db
          .select({ id: schema.customers.id, name: schema.customers.name })
          .from(schema.customers)
          .where(and(inArray(schema.customers.id, refIds), inArray(schema.customers.agentStatus, ["aktif", "nonaktif"])))
      : []
    ).map((a) => [a.id, a.name]),
  );
  const href = (id: string) => {
    const p = new URLSearchParams();
    if (id !== "semua") p.set("lihat", id);
    if (q) p.set("q", q);
    return `/admin/customer${p.size ? `?${p}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Customer"
        stats={[
          { label: "Semua customer", value: String(total.n), note: `${fresh.n} baru bulan ini` },
          { label: "Pernah order", value: String(ordered.length), note: `${[...buys.values()].filter((b) => b.n > 1).length} orang order lagi` },
          { label: "Punya tagihan", value: String(owing.length), href: "/admin/customer?lihat=belum" },
          { label: "Agen aktif", value: String(agents.n), href: "/admin/agen" },
          {
            label: "Keuntungan",
            value: money([...gain.values()].reduce((s, g) => s + g.margin, 0)),
            note: `dari ${[...gain.values()].filter((g) => g.counted).length} customer`,
            href: "/admin/laba",
          },
        ]}
        action={
          <Link href="/admin/customer/baru" className={btn.primary}>
            Tambah customer
          </Link>
        }
      />
      <Flash sp={sp} />
      <Tabs
        label="Pilih customer"
        items={FILTERS.map((f) => ({ href: href(f.id), label: f.label, active: f.id === filter }))}
      />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 lg:py-5">
        <form className="w-full sm:max-w-sm">
          {filter !== "semua" && <input type="hidden" name="lihat" value={filter} />}
          <Input
            name="q"
            defaultValue={q}
            aria-label="Cari nama atau nomor WA"
            placeholder="Cari nama atau nomor WA"
            type="search"
            className="!rounded-full !py-2.5"
          />
        </form>
        <Link
          href="/admin/import"
          className="tap text-sm font-semibold text-brand-700 underline underline-offset-4"
        >
          Import kontak lama dari HP
        </Link>
      </div>
      {rows.length === 0 ? (
        <Empty>
          {q
            ? "Tidak ada customer yang cocok."
            : filter === "semua"
              ? "Belum ada customer. Tambah manual atau import kontak lama."
              : "Tidak ada customer di sini."}
        </Empty>
      ) : (
        <>
          <ul className="divide-y divide-ink/10 border-t border-ink/10">
            {rows.map((c) => {
              const b = buys.get(c.id);
              return (
                <li key={c.id}>
                  <Link
                    href={`/admin/customer/${c.id}`}
                    className="-mx-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-3 py-3 transition-colors hover:bg-brand-50 lg:grid-cols-[auto_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_9rem] lg:gap-x-6"
                  >
                    <Monogram name={c.name} />
                    <span className="min-w-0">
                      <span className="block text-base font-semibold leading-snug lg:truncate lg:leading-normal">
                        {c.name}
                        {c.agentStatus === "aktif" && (
                          <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-800">
                            Agen
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-sm tabular-nums text-ink/70">
                        {displayWa(c.wa)}
                      </span>
                      {c.referredById != null && agentOf.has(c.referredById) && (
                        <span className="block truncate text-sm font-semibold text-brand-700">
                          Bawaan agen {agentOf.get(c.referredById)}
                        </span>
                      )}
                    </span>
                    <span className="hidden min-w-0 text-sm lg:block">
                      <span className="block">{b ? `${b.n} order` : "Belum pernah order"}</span>
                      <span className="block truncate text-xs text-ink/65">
                        {b
                          ? `terakhir ${fmtDate(b.last)}`
                          : `dari ${c.source}, gabung ${fmtDate(c.createdAt)}`}
                      </span>
                    </span>
                    <span className="hidden min-w-0 text-sm lg:block">
                      <Gain g={gain.get(c.id)} />
                    </span>
                    <span className="text-right text-sm tabular-nums">
                      {b && b.spent > 0 ? (
                        <span className="block font-bold">{fmtMoney(b.spent, "IDR")}</span>
                      ) : (
                        <span className="block text-ink/55">-</span>
                      )}
                      {b && b.due > 0 && (
                        <span className="block text-xs font-semibold text-brand-700">
                          Sisa {fmtMoney(b.due, "IDR")}
                        </span>
                      )}
                      <span className="block text-xs lg:hidden">
                        <GainShort g={gain.get(c.id)} />
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="py-3 text-xs text-ink/60">
            {rows.length} customer{rows.length === 100 ? " terbaru" : ""}. Nilai belanja dan keuntungan
            disetarakan ke Rupiah. Keuntungan dihitung seperti di halaman Laba: harga jual dikurangi
            modal, jemput, komisi, dan potongan poin, hanya dari order yang modalnya sudah diisi.
          </p>
        </>
      )}
    </>
  );
}
