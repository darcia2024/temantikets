import Link from "next/link";
import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Monogram } from "@/components/admin-list";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import { Empty, Field, Input, PageHeader } from "@/components/ui";
import { fmtMoney } from "@/lib/money";
import { getSettings } from "@/lib/settings";
import { convert, supplierBalances } from "@/lib/suppliers";
import { createSupplier } from "./actions";
import { SupplierFields } from "./supplier-fields";

export const metadata = { title: "Supplier" };

export default async function SuppliersPage({
  searchParams,
}: PageProps<"/admin/supplier">) {
  const sp = await searchParams;
  const db = await getDb();
  const [rows, balances, settings] = await Promise.all([
    db.select().from(schema.suppliers).orderBy(asc(schema.suppliers.name)),
    supplierBalances(),
    getSettings(),
  ]);
  const isLow = (s: (typeof rows)[number]) =>
    s.active && s.lowBalance != null && (balances.get(s.id) ?? 0) < s.lowBalance;
  const low = rows.filter(isLow);
  const partners = rows.filter((s) => s.kind === "partner");
  const deposits = rows.filter((s) => s.kind !== "partner");
  const owedIdr = partners.reduce(
    (n, s) => n + Math.round(convert(Math.max(0, -(balances.get(s.id) ?? 0)), s.currency, "IDR", settings.rates)),
    0,
  );
  const totalIdr = deposits.reduce(
    (n, s) => n + Math.round(convert(balances.get(s.id) ?? 0, s.currency, "IDR", settings.rates)),
    0,
  );

  return (
    <>
      <PageHeader
        title="Supplier & deposit"
        note={
          low.length
            ? `Saatnya top up: ${low.map((s) => s.name).join(", ")}.`
            : rows.length
              ? "Semua saldo masih di atas batas."
              : undefined
        }
        stats={[
          { label: "Total deposit", value: fmtMoney(totalIdr, "IDR"), note: "setara Rupiah" },
          { label: "Supplier aktif", value: String(rows.filter((s) => s.active).length) },
          { label: "Saldo menipis", value: String(low.length) },
          ...(partners.length
            ? [{ label: "Utang ke partner VOA", value: fmtMoney(owedIdr, "IDR"), note: "setara Rupiah" }]
            : []),
        ]}
      />
      <Flash sp={sp} />
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-14">
        <section>
          <h2 className="text-lg font-bold">Saldo per supplier</h2>
          {rows.length === 0 ? (
            <Empty>
              Belum ada supplier. Tambah konsolidator atau agen tempat lo issued tiket supaya saldo
              deposit terpantau.
            </Empty>
          ) : (
            <ul className="mt-1 divide-y divide-ink/10">
              {rows.map((s) => {
                const bal = balances.get(s.id) ?? 0;
                return (
                  <li key={s.id}>
                    <Link
                      href={`/admin/supplier/${s.id}`}
                      className="-mx-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-3 py-4 transition-colors hover:bg-brand-50"
                    >
                      <Monogram name={s.name} />
                      <span className="min-w-0">
                        <span className="block truncate text-base font-semibold">{s.name}</span>
                        <span className="block text-sm text-ink/70">
                          {s.kind === "partner" ? "Partner VOA" : s.kind.charAt(0).toUpperCase() + s.kind.slice(1)}
                          {!s.active && ", nonaktif"}
                        </span>
                      </span>
                      <span className="text-right tabular-nums">
                        <span className="block text-lg font-bold">
                          {s.kind === "partner" ? fmtMoney(Math.max(0, -bal), s.currency) : fmtMoney(bal, s.currency)}
                        </span>
                        {s.kind === "partner" && (
                          <span className="block text-xs text-ink/65">{bal < 0 ? "belum dibayar" : "lunas"}</span>
                        )}
                        {s.lowBalance != null && (
                          <span
                            className={`block text-xs ${isLow(s) ? "font-semibold text-brand-700" : "text-ink/65"}`}
                          >
                            {isLow(s) ? "Di bawah batas" : "Batas"} {fmtMoney(s.lowBalance, s.currency)}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-4 max-w-prose text-sm text-ink/70">
            Deposit terpotong harga modal sendiri saat booking dengan supplier ini ditandai Issued. Biaya
            reschedule dan refund ikut tercatat dari halaman booking. Partner VOA kebalikannya: tiap order VOA
            yang mulai diproses jadi utang ke partner, lalu lo catat pembayarannya di halaman partner itu.
          </p>
        </section>
        <section className="rounded-2xl bg-brand-50 p-5">
          <h2 className="text-lg font-bold">Tambah supplier</h2>
          <form action={createSupplier} className="mt-4 space-y-3">
            <SupplierFields />
            <Field label="Saldo deposit saat ini (opsional)">
              <Input name="opening" inputMode="decimal" />
            </Field>
            <SubmitButton>Simpan supplier</SubmitButton>
          </form>
        </section>
      </div>
    </>
  );
}
