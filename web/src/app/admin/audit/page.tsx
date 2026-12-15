import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Badge, btn, Card, Empty, PageHeader, Tabs } from "@/components/ui";
import { fmtDateTime } from "@/lib/time";

export const metadata = { title: "Audit log" };

const entityLabel: Record<string, string> = {
  booking: "Booking",
  booking_change: "Perubahan",
  voa: "VOA",
  student_visa: "Visa student",
  customer: "Customer",
  passenger: "Penumpang",
  payment: "Pembayaran",
  supplier: "Supplier",
  supplier_ledger: "Deposit",
  request: "Request",
  settings: "Pengaturan",
  file: "File",
  points: "Poin",
  debt: "Hutang",
  debt_payment: "Bayar hutang",
  expense: "Biaya usaha",
};
const actionLabel: Record<string, string> = {
  create: "dibuat",
  update: "diubah",
  delete: "dihapus",
  rates: "kurs dan modal",
  dar: "sambungan DAR",
  invoice: "pengaturan invoice",
};

const hrefFor = (entity: string, id: number | null) =>
  id == null
    ? null
    : entity === "booking"
      ? `/admin/tiket/${id}`
      : entity === "voa"
        ? `/admin/voa/${id}`
        : entity === "student_visa"
          ? `/admin/visa-student/${id}`
        : entity === "customer"
          ? `/admin/customer/${id}`
          : entity === "supplier"
            ? `/admin/supplier/${id}`
            : null;

const HIDDEN = new Set([
  "updatedAt",
  "createdAt",
  "id",
  "receiptToken",
  "shareToken",
]);

/** Field-level diff for display: only keys whose value changed. */
function diff(
  before: unknown,
  after: unknown,
): { key: string; from: unknown; to: unknown }[] {
  const b = (before ?? {}) as Record<string, unknown>;
  const a = (after ?? {}) as Record<string, unknown>;
  // Updates often log only the changed fields in `after`; compare just those.
  const keys =
    before && after
      ? Object.keys(a)
      : [...new Set([...Object.keys(b), ...Object.keys(a)])];
  const same = (x: unknown, y: unknown) =>
    JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
  return keys
    .filter((k) => !HIDDEN.has(k) && !same(b[k], a[k]))
    .map((k) => ({ key: k, from: b[k], to: a[k] }));
}

const show = (v: unknown) =>
  v == null || v === ""
    ? "–"
    : typeof v === "object"
      ? JSON.stringify(v)
      : String(v);

function Changes({ items, className = "" }: { items: { key: string; from: unknown; to: unknown }[]; className?: string }) {
  return (
    <ul className={`space-y-0.5 text-xs lg:text-sm ${className}`}>
      {items.map((c) => (
        <li key={c.key} className="wrap-anywhere">
          <span className="text-gray-500">{c.key}</span>:{" "}
          <span className="text-red-700 line-through">{show(c.from)}</span> →{" "}
          <span className="text-emerald-700">{show(c.to)}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function AuditPage({
  searchParams,
}: PageProps<"/admin/audit">) {
  const sp = await searchParams;
  const entity =
    typeof sp.entity === "string" && entityLabel[sp.entity] ? sp.entity : null;
  const shown = Math.min(1000, Math.max(50, Number(sp.n) || 50));
  const db = await getDb();
  const found = await db
    .select()
    .from(schema.auditLog)
    .where(entity ? eq(schema.auditLog.entity, entity) : undefined)
    .orderBy(desc(schema.auditLog.createdAt))
    .limit(shown + 1);

  const rows = found.slice(0, shown);

  return (
    <>
      <PageHeader title="Audit log" note="Siapa mengubah apa, dan kapan. Yang terbaru di atas." />
      <Tabs
        label="Saring catatan"
        items={[
          { href: "/admin/audit", label: "Semua", active: !entity },
          ...Object.entries(entityLabel).map(([k, label]) => ({
            href: `/admin/audit?entity=${k}`,
            label,
            active: entity === k,
          })),
        ]}
      />
      {rows.length === 0 ? (
        <Empty>Belum ada catatan.</Empty>
      ) : (
        <div className="[&>:first-child]:border-t-0">
          {rows.map((r) => {
            const changes = diff(r.before, r.after).slice(0, 8);
            const href = hrefFor(r.entity, r.entityId);
            return (
              <Card
                key={r.id}
                className="text-sm lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-x-10"
              >
                <div>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">
                    {entityLabel[r.entity] ?? r.entity}{" "}
                    {href ? (
                      <Link href={href} className="tap text-brand-700 underline">
                        #{r.entityId}
                      </Link>
                    ) : r.entityId != null ? (
                      `#${r.entityId}`
                    ) : null}{" "}
                    {actionLabel[r.action] ?? r.action}
                  </p>
                  <Badge tone={r.actor === "owner" ? "blue" : "violet"}>
                    {r.actor}
                  </Badge>
                </div>
                <p className="text-xs text-gray-500">
                  {fmtDateTime(r.createdAt)}
                </p>
                </div>
                {changes.length > 2 || JSON.stringify(changes).length > 400 ? (
                  <>
                    {/* A phone shows the long ones on request. */}
                    <details className="lg:hidden">
                      <summary className="text-sm font-semibold text-brand-700">{changes.length} perubahan</summary>
                      <Changes items={changes} />
                    </details>
                    <Changes items={changes} className="hidden lg:block" />
                  </>
                ) : (
                  changes.length > 0 && <Changes items={changes} className="mt-2 lg:mt-0" />
                )}
              </Card>
            );
          })}
        </div>
      )}
      {found.length > shown && shown < 1000 && (
        <Link
          href={`/admin/audit?${new URLSearchParams({ ...(entity && { entity }), n: String(shown + 50) })}`}
          scroll={false}
          className={`${btn.secondary} mt-4 max-lg:w-full`}
        >
          Tampilkan 50 lagi
        </Link>
      )}
    </>
  );
}
