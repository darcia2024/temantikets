import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { acceptProof, rejectProof } from "@/app/admin/kas/actions";
import { billNow, type Bill } from "@/lib/invoice";
import { invoiceText } from "@/lib/invoice-access";
import { fmtMoney } from "@/lib/money";
import {
  ensurePayToken,
  orderBalance,
  targetIs,
  type PayTarget,
} from "@/lib/payments";
import { getSettings } from "@/lib/settings";
import { fmtDateTime } from "@/lib/time";
import { appUrl, templates, waLink } from "@/lib/wa";
import { CopyButton } from "./copy-button";
import { SubmitButton } from "./submit-button";
import { Badge, Card, Input, SectionTitle, Select, WaButton } from "./ui";

/** Invoice link + transfer receipts sent by the customer, for the owner to accept or reject. */
export async function ProofsSection({
  target,
  back,
  customer,
  code,
  defaultKind,
  currentBalance,
  bill: givenBill,
}: {
  target: PayTarget;
  back: string;
  customer: { name: string; wa: string; waParent: string | null };
  code: string;
  defaultKind: "dp" | "pelunasan" | "penuh";
  currentBalance?: Awaited<ReturnType<typeof orderBalance>>;
  /** What is asked now; only VOA has steps (deposit, then the rest). */
  bill?: Bill;
}) {
  const db = await getDb();
  const settings = await getSettings();
  const [rows, balance, token] = await Promise.all([
    db
      .select({
        p: schema.paymentProofs,
        shareToken: schema.files.shareToken,
        filename: schema.files.filename,
      })
      .from(schema.paymentProofs)
      .innerJoin(schema.files, eq(schema.files.id, schema.paymentProofs.fileId))
      .where(targetIs(schema.paymentProofs, target))
      .orderBy(desc(schema.paymentProofs.createdAt)),
    currentBalance ?? orderBalance(target, settings),
    ensurePayToken(target),
  ]);
  const bill = givenBill ?? billNow({ kind: "booking", status: "" }, balance);
  const url = appUrl(`/invoice/${token}`);
  const msg = (name: string) =>
    templates.invoice(name, code, bill, balance.currency, invoiceText(url, settings.invoicePassword));
  const pending = rows.filter((r) => r.p.status === "menunggu");
  const done = rows.filter((r) => r.p.status !== "menunggu");

  return (
    <>
      <SectionTitle>
        Invoice & bukti transfer
        {pending.length > 0 ? ` (${pending.length} menunggu)` : ""}
      </SectionTitle>
      <Card className="space-y-3 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-500">Sudah dibayar / total</span>
          <span className="font-medium">
            {fmtMoney(balance.paid, balance.currency)} /{" "}
            {fmtMoney(balance.total, balance.currency)}
          </span>
        </div>
        {balance.due ? (
          <div className="flex justify-between gap-3">
            <span className="text-gray-500">Ditagih sekarang</span>
            <span className="text-right font-medium">
              {bill.label}, {fmtMoney(bill.amount, balance.currency)}
            </span>
          </div>
        ) : null}
        <a
          href={`/invoice/${token}`}
          target="_blank"
          className="block break-all text-xs text-brand-700 underline"
        >
          {url}
        </a>
        <div className="flex flex-wrap gap-2">
          <WaButton href={waLink(customer.wa, msg(customer.name))}>
            Kirim invoice
          </WaButton>
          {customer.waParent && (
            <WaButton href={waLink(customer.waParent, msg("Bapak/Ibu"))}>
              Ke orang tua
            </WaButton>
          )}
          <CopyButton text={invoiceText(url, settings.invoicePassword)} label="Salin link" />
        </div>

        {pending.map(({ p, shareToken, filename }) => (
          <div
            key={p.id}
            className="rounded-xl bg-brand-200 p-4 text-navy"
          >
            <div className="flex items-center justify-between">
              <p className="font-semibold">{fmtMoney(p.amount, p.currency)}</p>
              <Badge tone="amber">Menunggu cek</Badge>
            </div>
            <p className="text-xs text-gray-600">
              {p.payerName ?? "Tanpa nama"} ·{" "}
              {p.source === "link" ? "link bayar" : "akun member"} ·{" "}
              {fmtDateTime(p.createdAt)}
            </p>
            {p.note && <p className="mt-1 text-xs">{p.note}</p>}
            <a
              href={`/f/${shareToken}`}
              target="_blank"
              className="mt-1 inline-block text-xs font-semibold text-brand-700 underline max-lg:py-2.5"
            >
              Lihat bukti: {filename}
            </a>
            <p className="mt-1 text-xs text-gray-500">
              Cek dulu di mutasi rekening sebelum menerima.
            </p>
            <form
              action={acceptProof.bind(null, p.id, back)}
              className="mt-2 grid grid-cols-2 gap-2"
            >
              <Select name="kind" defaultValue={defaultKind}>
                <option value="dp">DP</option>
                <option value="pelunasan">Pelunasan</option>
                <option value="penuh">Bayar penuh</option>
              </Select>
              <Select name="currency" defaultValue={p.currency}>
                <option>IDR</option>
                <option>EGP</option>
                <option>USD</option>
              </Select>
              <Input
                name="amount"
                aria-label="Nominal"
                className="col-span-2"
                inputMode="decimal"
                defaultValue={String(p.amount)}
              />
              <SubmitButton className="col-span-2">
                Terima, catat pembayaran
              </SubmitButton>
            </form>
            <form
              action={rejectProof.bind(null, p.id, back)}
              className="mt-2 flex gap-2"
            >
              <Input
                name="reason"
                placeholder="Alasan tolak (dilihat customer)"
              />
              <SubmitButton variant="danger">Tolak</SubmitButton>
            </form>
          </div>
        ))}

        {done.length > 0 && (
          <ul className="divide-y divide-ink/15 text-xs">
            {done.map(({ p, shareToken }) => (
              <li
                key={p.id}
                className="flex items-center justify-between py-1.5"
              >
                <a
                  href={`/f/${shareToken}`}
                  target="_blank"
                  className="text-brand-700 underline"
                >
                  {fmtMoney(p.amount, p.currency)} · {fmtDateTime(p.createdAt)}
                </a>
                <Badge tone={p.status === "diterima" ? "green" : "red"}>
                  {p.status}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
