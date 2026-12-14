import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import {
  Field,
  Input,
  PageHeader,
  SectionTitle,
  Select,
  Textarea,
} from "@/components/ui";
import { displayWa } from "@/lib/phone";
import { getSettings } from "@/lib/settings";
import { createStudentVisa } from "../actions";
import { ApplicantFields, ShippingFields } from "../fields";

export const metadata = { title: "Order visa student baru" };

export default async function NewStudentVisaPage({
  searchParams,
}: PageProps<"/admin/visa-student/baru">) {
  const sp = await searchParams;
  const db = await getDb();
  const settings = await getSettings();
  const customerId = Number(sp.customer) || null;
  const customer = customerId
    ? await db.query.customers.findFirst({
        where: eq(schema.customers.id, customerId),
      })
    : null;
  const [customers, people] = await Promise.all([
    customer
      ? []
      : db
          .select({
            id: schema.customers.id,
            name: schema.customers.name,
            wa: schema.customers.wa,
          })
          .from(schema.customers)
          .orderBy(desc(schema.customers.createdAt))
          .limit(300),
    customer
      ? db
          .select()
          .from(schema.passengers)
          .where(eq(schema.passengers.customerId, customer.id))
      : [],
  ]);

  return (
    <>
      <PageHeader
        title="Order Visa Entry Student"
        back={
          customer ? `/admin/customer/${customer.id}` : "/admin/visa-student"
        }
      />
      <Flash sp={sp} />
      <form action={createStudentVisa} className="max-w-3xl">
        <SectionTitle>Customer</SectionTitle>
        {customer ? (
          <p>
            <input type="hidden" name="fromCustomer" value={customer.id} />
            <span className="font-semibold">{customer.name}</span>,{" "}
            {displayWa(customer.wa)}
          </p>
        ) : (
          <div className="space-y-3">
            {customers.length > 0 && (
              <Field label="Pilih customer">
                <Select name="customerId" defaultValue="">
                  <option value="">Customer baru, isi di bawah</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({displayWa(c.wa)})
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nama customer baru">
                <Input name="name" />
              </Field>
              <Field label="Nomor WhatsApp">
                <Input name="wa" type="tel" placeholder="0812..." />
              </Field>
            </div>
          </div>
        )}

        <SectionTitle>Pemohon visa</SectionTitle>
        <div className="space-y-3">
          {people.length > 0 && (
            <Field
              label="Pemohon"
              hint="Pilih orang yang datanya sudah tersimpan, atau isi pemohon baru di bawah."
            >
              <Select name="passengerId" defaultValue="">
                <option value="">Pemohon baru, isi di bawah</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <ApplicantFields required={people.length === 0} />
        </div>

        <SectionTitle>Alamat pengiriman paspor</SectionTitle>
        <div className="space-y-3">
          <ShippingFields />
        </div>

        <SectionTitle>Biaya dan catatan</SectionTitle>
        <div className="space-y-3">
          <Field
            label="Biaya (Rp)"
            hint="Sudah termasuk ongkos kirim. Harga standar diatur di Pengaturan."
          >
            <Input
              name="priceIdr"
              inputMode="numeric"
              defaultValue={settings.offers.studentVisaIdr}
              required
            />
          </Field>
          <Field label="Catatan internal">
            <Textarea name="notes" />
          </Field>
        </div>
        <SubmitButton className="mt-6 w-full sm:w-auto">
          Buat order
        </SubmitButton>
        <p className="mt-2 text-sm text-ink/65">
          Foto paspor, tadaruj, dan pas foto diupload setelah order dibuat.
        </p>
      </form>
    </>
  );
}
