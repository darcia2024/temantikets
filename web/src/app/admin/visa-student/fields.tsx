import type { schema } from "@/db";
import { Field, Input, Textarea } from "@/components/ui";

type Passenger = typeof schema.passengers.$inferSelect;
type Order = typeof schema.studentVisas.$inferSelect;

export function ApplicantFields({
  p,
  campus,
  required = true,
}: {
  p?: Passenger;
  campus?: string | null;
  required?: boolean;
}) {
  return (
    <>
      <Field label="Nama sesuai paspor">
        <Input
          name="fullName"
          required={required}
          defaultValue={p?.fullName ?? ""}
          className="uppercase"
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="No. paspor">
          <Input
            name="passportNo"
            defaultValue={p?.passportNo ?? ""}
            className="uppercase"
          />
        </Field>
        <Field label="Tanggal lahir">
          <Input
            name="birthDate"
            type="date"
            defaultValue={p?.birthDate ?? ""}
          />
        </Field>
        <Field label="Paspor berlaku s/d">
          <Input
            name="passportExpiry"
            type="date"
            defaultValue={p?.passportExpiry ?? ""}
          />
        </Field>
      </div>
      <Field label="Kampus dan jurusan">
        <Input
          name="campus"
          defaultValue={campus ?? ""}
          placeholder="Mis. Al-Azhar, Ushuluddin, tingkat 2"
        />
      </Field>
    </>
  );
}

export function ShippingFields({ s }: { s?: Order }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nama penerima">
          <Input name="recipientName" defaultValue={s?.recipientName ?? ""} />
        </Field>
        <Field label="No. HP penerima">
          <Input
            name="recipientWa"
            type="tel"
            defaultValue={s?.recipientWa ?? ""}
          />
        </Field>
      </div>
      <Field
        label="Alamat lengkap"
        hint="Jalan, nomor, RT/RW, kelurahan, kecamatan, kota, dan kode pos."
      >
        <Textarea
          name="shippingAddress"
          defaultValue={s?.shippingAddress ?? ""}
        />
      </Field>
    </>
  );
}
