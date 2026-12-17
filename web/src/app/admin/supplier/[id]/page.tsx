import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq, sum } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Flash } from "@/components/flash";
import { DetailColumns } from "@/components/admin-list";
import { SubmitButton } from "@/components/submit-button";
import {
  Badge,
  Card,
  Empty,
  Field,
  Input,
  PageHeader,
  SectionTitle,
  Select,
} from "@/components/ui";
import { idParam } from "@/lib/form";
import { fmtMoney } from "@/lib/money";
import { supplierBalances } from "@/lib/suppliers";
import { fmtDateTime } from "@/lib/time";
import { addLedgerEntry, deleteSupplier, updateSupplier } from "../actions";
import { SupplierFields } from "../supplier-fields";

const kindLabel: Record<string, string> = {
  topup: "Top up",
  potong: "Issued",
  refund: "Refund",
  koreksi: "Koreksi",
};

export default async function SupplierPage({
  params,
  searchParams,
}: PageProps<"/admin/supplier/[id]">) {
  const id = idParam((await params).id);
  const sp = await searchParams;
  const db = await getDb();
  const s = await db.query.suppliers.findFirst({
    where: eq(schema.suppliers.id, id),
  });
  if (!s) notFound();
  const [ledger, balances] = await Promise.all([
    db
      .select({ l: schema.supplierLedger, code: schema.bookings.code, voaCode: schema.voaOrders.code })
      .from(schema.supplierLedger)
      .leftJoin(
        schema.bookings,
        eq(schema.bookings.id, schema.supplierLedger.bookingId),
      )
      .leftJoin(schema.voaOrders, eq(schema.voaOrders.id, schema.supplierLedger.voaId))
      .where(eq(schema.supplierLedger.supplierId, id))
      .orderBy(desc(schema.supplierLedger.createdAt))
      .limit(200),
    supplierBalances(),
  ]);
  const bal = balances.get(id) ?? 0;
  const low = s.lowBalance != null && bal < s.lowBalance;

  const sums = await db
    .select({ kind: schema.supplierLedger.kind, total: sum(schema.supplierLedger.amount) })
    .from(schema.supplierLedger)
    .where(eq(schema.supplierLedger.supplierId, id))
    .groupBy(schema.supplierLedger.kind);
  const sumOf = (k: string) => Number(sums.find((r) => r.kind === k)?.total ?? 0);
  // A VOA partner is paid after the work: the balance is what we owe them.
  const partner = s.kind === "partner";
  const owe = Math.max(0, -bal);
  const label = (k: string) => (partner ? ({ potong: "Order VOA", topup: "Bayar" } as Record<string, string>)[k] : undefined) ?? kindLabel[k] ?? k;

  return (
    <>
      <PageHeader
        title={s.name}
        back="/admin/supplier"
        note={
          partner
            ? owe > 0
              ? `Belum dibayar ke ${s.name}: ${fmtMoney(owe, s.currency)}.`
              : bal > 0
                ? `Lebih bayar ${fmtMoney(bal, s.currency)}, jadi titipan untuk order berikutnya.`
                : "Semua order sudah dibayar."
            : low
              ? `Saldo di bawah batas ${fmtMoney(s.lowBalance, s.currency)}. Saatnya top up.`
              : s.active
                ? "Saldo aman."
                : "Supplier ini nonaktif."
        }
        stats={
          partner
            ? [
                { label: "Belum dibayar", value: fmtMoney(owe, s.currency) },
                { label: "Total order VOA", value: fmtMoney(Math.abs(sumOf("potong")), s.currency) },
                { label: "Sudah dibayar", value: fmtMoney(sumOf("topup"), s.currency) },
              ]
            : [
                { label: "Saldo deposit", value: fmtMoney(bal, s.currency) },
                { label: "Total top up", value: fmtMoney(sumOf("topup"), s.currency) },
                { label: "Terpakai untuk issued", value: fmtMoney(Math.abs(sumOf("potong")), s.currency) },
              ]
        }
      />
      <Flash sp={sp} />
      <DetailColumns
        main={
          <>
      <SectionTitle>Mutasi</SectionTitle>
      {ledger.length === 0 ? (
        <Empty>Belum ada mutasi.</Empty>
      ) : (
        <Card className="divide-y divide-ink/15 p-0">
          {ledger.map(({ l, code, voaCode }) => (
            <div
              key={l.id}
              className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium">
                  {label(l.kind)}{" "}
                  {l.bookingId && code && (
                    <Link
                      href={`/admin/tiket/${l.bookingId}`}
                      className="text-brand-700 underline"
                    >
                      {code}
                    </Link>
                  )}
                  {l.voaId && voaCode && (
                    <Link href={`/admin/voa/${l.voaId}`} className="text-brand-700 underline">
                      {voaCode}
                    </Link>
                  )}
                </p>
                <p className="truncate text-xs text-gray-500">
                  {fmtDateTime(l.createdAt)}
                  {l.note ? ` · ${l.note}` : ""}
                </p>
              </div>
              <span
                className={`shrink-0 font-semibold ${l.amount < 0 ? "text-red-700" : "text-emerald-700"}`}
              >
                {l.amount > 0 ? "+" : ""}
                {fmtMoney(l.amount, s.currency)}
              </span>
            </div>
          ))}
        </Card>
      )}

          </>
        }
        side={
          <>
      <section className="rounded-2xl !bg-brand-50 !p-5">
        <h2 className="mb-4 text-lg font-bold">
          {partner ? "Catat pembayaran ke partner" : "Catat top up atau koreksi"}
        </h2>
        {partner && (
          <p className="-mt-2 mb-4 text-sm text-ink/70">
            Tiap order VOA yang mulai diproses otomatis tercatat sebagai utang: modal per orang dikali jumlah
            orang. Catat di sini setiap kali lo transfer ke partner.
          </p>
        )}
        <form action={addLedgerEntry.bind(null, id)} className="space-y-3">
          <div className="grid grid-cols-2 gap-3 [&>:last-child]:col-span-2">
            <Field label="Jenis">
              <Select name="kind" defaultValue="topup">
                <option value="topup">{partner ? "Bayar" : "Top up"}</option>
                <option value="koreksi">Koreksi</option>
              </Select>
            </Field>
            <Field label="Arah (koreksi)">
              <Select name="direction" defaultValue="tambah">
                <option value="tambah">Tambah</option>
                <option value="kurang">Kurang</option>
              </Select>
            </Field>
            <Field label={`Nominal (${s.currency})`}>
              <Input name="amount" inputMode="decimal" required />
            </Field>
          </div>
          <Field label="Keterangan">
            <Input
              name="note"
              placeholder="Transfer BCA 20/11, selisih rekonsiliasi..."
            />
          </Field>
          <SubmitButton>Simpan</SubmitButton>
        </form>
      </section>
      {s.notes && <p className="mt-5 whitespace-pre-line text-sm text-ink/75">{s.notes}</p>}
      <details className="mt-6 border-t border-ink/15 py-4">
        <summary className="cursor-pointer text-sm font-semibold text-gray-600">
          Ubah supplier
        </summary>
        <form action={updateSupplier.bind(null, id)} className="mt-4 space-y-3">
          <SupplierFields s={s} />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="active"
              defaultChecked={s.active}
              className="h-4 w-4"
            />{" "}
            Aktif (muncul di pilihan booking)
          </label>
          <div className="flex gap-2">
            <SubmitButton>Simpan</SubmitButton>
            <SubmitButton
              variant="danger"
              formAction={deleteSupplier.bind(null, id)}
              confirm={`Hapus ${s.name}?`}
            >
              Hapus
            </SubmitButton>
          </div>
        </form>
        <p className="mt-2 text-xs text-gray-500">
          Status:{" "}
          <Badge tone={s.active ? "green" : "gray"}>
            {s.active ? "aktif" : "nonaktif"}
          </Badge>
        </p>
      </details>
          </>
        }
      />
    </>
  );
}
