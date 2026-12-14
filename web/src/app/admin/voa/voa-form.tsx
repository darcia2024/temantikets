import type { schema } from "@/db";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { SegmentFields } from "@/components/segment-fields";
import { SubmitButton } from "@/components/submit-button";
import type { VoaTier } from "@/lib/settings";
import { PAY_PLAN_LABEL, VOA_AIRLINES } from "@/lib/status";
import { visaSubmissionRule } from "@/lib/visa-policy";
import { TZ_CAIRO, utcToLocalInput } from "@/lib/time";

type Voa = typeof schema.voaOrders.$inferSelect;

export function VoaFields({
  v,
  tiers,
  noticeDays,
  defaultPax,
}: {
  v?: Voa;
  tiers: VoaTier[];
  noticeDays: number;
  defaultPax?: number;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Jumlah orang">
          <Input
            name="pax"
            type="number"
            min={1}
            defaultValue={v?.pax ?? defaultPax ?? 1}
            required
          />
        </Field>
        <Field
          label="Tarif USD/orang"
          hint="Kosongkan = otomatis dari tabel."
        >
          <Input
            name="rateUsd"
            inputMode="decimal"
            defaultValue={v?.rateUsd ?? ""}
          />
        </Field>
      </div>
      <p className="-mt-2 text-xs text-gray-500">
        Tabel tarif:{" "}
        {tiers
          .map(
            (t) =>
              `${t.label} ${t.maxPax == null ? `${t.minPax}+` : t.minPax === t.maxPax ? t.minPax : `${t.minPax}-${t.maxPax}`} org: ${t.rateUsd != null ? `$${t.rateUsd}` : "nego"}`,
          )
          .join(" · ")}
      </p>
      {!v && (
        <Field label="Cara bayar" hint="Bisa diganti lagi di halaman order.">
          <Select name="payPlan" defaultValue="dp">
            <option value="dp">{PAY_PLAN_LABEL.dp}</option>
            <option value="akhir">{PAY_PLAN_LABEL.akhir}</option>
          </Select>
        </Field>
      )}
      <Field label="Jadwal mendarat di Kairo" hint={visaSubmissionRule(noticeDays)}>
        <Input
          name="arrivalAt"
          type="datetime-local"
          defaultValue={utcToLocalInput(v?.arrivalAt, TZ_CAIRO)}
        />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Maskapai" hint="Bisa diproses untuk semua maskapai. Ketik nama maskapai jika tidak ada di saran.">
          <Input
            name="airline"
            list="voa-airlines"
            defaultValue={v?.airline ?? ""}
          />
          <datalist id="voa-airlines">
            {VOA_AIRLINES.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </Field>
        <Field label="No. penerbangan">
          <Input
            name="flightNo"
            defaultValue={v?.flightNo ?? ""}
            className="uppercase"
          />
        </Field>
        <Field label="Terminal">
          <Select name="terminal" defaultValue={v?.terminal ?? ""}>
            <option value="">-</option>
            <option>T1</option>
            <option>T2</option>
            <option>T3</option>
          </Select>
        </Field>
      </div>
      <fieldset className="border-t border-ink/15 pt-4">
        <legend className="sr-only">Penerbangan ke Kairo</legend>
        <p className="text-sm font-semibold">
          Penerbangan ke Kairo (tampil di halaman Lacak)
        </p>
        <p className="mb-3 text-xs text-ink/65">
          Dari bandara asal sampai CAI, satu baris per penerbangan termasuk
          transit. Penerbangan pulang tidak perlu. Jam ditulis sesuai waktu
          lokal bandaranya. Kalau diisi, jadwal mendarat dan nomor penerbangan
          di atas otomatis ikut penerbangan terakhir.
        </p>
        <SegmentFields
          segments={v?.segments}
          airlineList="voa-airlines"
          rows={3}
          openFirst={false}
        />
      </fieldset>
      <Field label="Catatan">
        <Textarea
          name="notes"
          defaultValue={v?.notes ?? ""}
          placeholder="Umrah transit, wisuda, kebutuhan khusus..."
        />
      </Field>
      <SubmitButton className="w-full">
        {v ? "Simpan perubahan" : "Buat order VOA"}
      </SubmitButton>
    </>
  );
}
