import Link from "next/link";
import { desc, ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Flash } from "@/components/flash";
import { btn, Card, Empty, Input, PageHeader } from "@/components/ui";
import { displayWa } from "@/lib/phone";
import { fmtDate } from "@/lib/time";

export const metadata = { title: "Customer" };

export default async function CustomersPage({
  searchParams,
}: PageProps<"/admin/customer">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const db = await getDb();
  const digits = q.replace(/\D/g, "");
  const rows = await db
    .select()
    .from(schema.customers)
    .where(
      q
        ? or(
            ilike(schema.customers.name, `%${q}%`),
            digits.length >= 4
              ? ilike(schema.customers.wa, `%${digits.replace(/^0/, "")}%`)
              : undefined,
          )
        : undefined,
    )
    .orderBy(desc(schema.customers.createdAt))
    .limit(100);

  return (
    <>
      <PageHeader
        title="Customer"
        action={
          <Link href="/admin/customer/baru" className={btn.primary}>
            + Baru
          </Link>
        }
      />
      <Flash sp={sp} />
      <form className="mb-4">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Cari nama atau nomor WA..."
          type="search"
        />
      </form>
      {rows.length === 0 ? (
        <Empty>
          {q
            ? "Tidak ada customer yang cocok."
            : "Belum ada customer. Tambah manual atau import kontak lama."}
        </Empty>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-2xl bg-white ring-1 ring-ink/5 lg:block">
            <table className="w-full text-sm">
              <thead className="bg-brand-50/50">
                <tr className="border-b border-ink/5 text-left text-xs uppercase tracking-[0.06em] text-ink/60">
                  <th className="px-4 py-3 font-medium">Nama</th>
                  <th className="px-4 py-3 font-medium">WhatsApp</th>
                  <th className="px-4 py-3 font-medium">Sumber</th>
                  <th className="px-4 py-3 font-medium">Kode ajakan</th>
                  <th className="px-4 py-3 font-medium">Bergabung</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr
                    key={c.id}
                    className="group border-b border-ink/5 last:border-0 hover:bg-brand-50/40"
                  >
                    <td className="px-4 py-3 font-medium">
                      <Link
                        href={`/admin/customer/${c.id}`}
                        className="group-hover:underline"
                      >
                        {c.name}
                      </Link>
                      {c.agentStatus === "aktif" && (
                        <span className="ml-2 rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-700">
                          Agen
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink/80">
                      {displayWa(c.wa)}
                    </td>
                    <td className="px-4 py-3 capitalize text-ink/75">
                      {c.source}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm tabular-nums text-ink/65">
                      {c.referralCode ?? "-"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-ink/65">
                      {fmtDate(c.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/customer/${c.id}`}
                        className="text-xs font-medium text-brand-700 hover:underline"
                      >
                        Buka →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="border-t border-ink/5 px-4 py-2.5 text-xs text-ink/60">
              {rows.length} customer
              {rows.length === 100 ? " (100 terbaru)" : ""}
            </p>
          </div>
          <Card className="divide-y divide-gray-100 p-0 lg:hidden">
            {rows.map((c) => (
              <Link
                key={c.id}
                href={`/admin/customer/${c.id}`}
                className="flex items-center justify-between px-4 py-3 hover:bg-gray-50"
              >
                <div>
                  <p className="font-medium">{c.name}</p>
                  <p className="text-sm text-gray-500">{displayWa(c.wa)}</p>
                </div>
                <span className="text-gray-300">›</span>
              </Link>
            ))}
          </Card>
        </>
      )}
      <p className="mt-4 text-center text-sm">
        <Link href="/admin/import" className="text-brand-600 underline">
          Import kontak lama dari HP
        </Link>
      </p>
    </>
  );
}
