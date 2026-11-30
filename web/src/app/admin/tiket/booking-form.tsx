import type { schema } from "@/db";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { MAX_SEGMENTS } from "@/lib/itinerary";
import { AIRLINES, ROUTES } from "@/lib/status";
import { routeTimeZone, TZ_WIB, utcToLocalInput } from "@/lib/time";

type Booking = typeof schema.bookings.$inferSelect;
type Supplier = { id: number; name: string };

export function BookingFields({
  b,
  defaultRoute,
  defaultTrip,
  suppliers,
}: {
  b?: Booking;
  defaultRoute?: string;
  defaultTrip?: "oneway" | "return";
  suppliers: Supplier[];
}) {
  const route = b?.route ?? defaultRoute ?? "CGK-CAI";
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Rute">
          <Select name="route" defaultValue={route}>
            {ROUTES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
        <Field label="Jenis tiket" hint="Menentukan komisi agen.">
          <Select
            name="tripType"
            defaultValue={b?.tripType ?? defaultTrip ?? "oneway"}
          >
            <option value="oneway">Sekali jalan</option>
            <option value="return">Pulang-pergi</option>
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <Field label="Maskapai">
          <Input
            name="airline"
            list="airlines"
            defaultValue={b?.airline ?? ""}
          />
          <datalist id="airlines">
            {AIRLINES.map((a) => (
              <option key={a} value={a} />
            ))}
          </datalist>
        </Field>
      </div>
      <Field
        label="Berangkat"
        hint="Jam lokal bandara asal (WIB untuk CGK, waktu Kairo untuk CAI)."
      >
        <Input
          name="departAt"
          type="datetime-local"
          defaultValue={utcToLocalInput(b?.departAt, routeTimeZone(route))}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="PNR / kode booking">
          <Input name="pnr" defaultValue={b?.pnr ?? ""} className="uppercase" />
        </Field>
        <Field
          label="Supplier"
          hint={
            suppliers.length === 0 ? "Tambah di Lainnya → Supplier" : undefined
          }
        >
          <Select name="supplierId" defaultValue={b?.supplierId ?? ""}>
            <option value="">
              {b?.supplier && !b.supplierId ? `${b.supplier} (lama)` : "-"}
            </option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field
        label="Time limit (WIB)"
        hint="Isi PNR + time limit untuk langsung jadi HOLD dan muncul alarm."
      >
        <Input
          name="timeLimitAt"
          type="datetime-local"
          defaultValue={utcToLocalInput(b?.timeLimitAt, TZ_WIB)}
        />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Mata uang">
          <Select name="currency" defaultValue={b?.currency ?? "IDR"}>
            <option>IDR</option>
            <option>USD</option>
            <option>EGP</option>
          </Select>
        </Field>
        <Field label="Harga modal">
          <Input
            name="costPrice"
            inputMode="decimal"
            defaultValue={b?.costPrice ?? ""}
          />
        </Field>
        <Field label="Harga jual">
          <Input
            name="sellPrice"
            inputMode="decimal"
            defaultValue={b?.sellPrice ?? ""}
          />
        </Field>
      </div>
      <Field
        label="Nomor tiket"
        hint="Pisahkan dengan koma, urut sesuai penumpang."
      >
        <Input name="ticketNumbers" defaultValue={b?.ticketNumbers ?? ""} />
      </Field>

      <fieldset className="rounded-2xl bg-[#f3f6f9] p-4">
        <legend className="sr-only">Itinerary</legend>
        <p className="text-sm font-semibold">
          Itinerary (tampil di akun customer)
        </p>
        <p className="mb-3 text-xs text-ink/55">
          Satu baris per penerbangan, termasuk transit dan penerbangan pulang.
          Jam ditulis sesuai waktu lokal bandaranya.
        </p>
        <div className="space-y-3">
          {Array.from({ length: MAX_SEGMENTS }, (_, i) => {
            const s = b?.segments?.[i];
            const filled = !!s || i === 0;
            return (
              <details
                key={i}
                open={filled}
                className="rounded-xl bg-white p-3 ring-1 ring-ink/5"
              >
                <summary className="cursor-pointer text-sm font-medium">
                  Penerbangan {i + 1}
                  {s
                    ? ` · ${s.flightNo} ${s.from} → ${s.to}`
                    : i > 0
                      ? " (opsional)"
                      : ""}
                </summary>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Field label="No. penerbangan">
                    <Input
                      name={`seg${i}_flightNo`}
                      defaultValue={s?.flightNo ?? ""}
                      placeholder="SV 817"
                      className="uppercase"
                    />
                  </Field>
                  <Field label="Maskapai (jika beda)">
                    <Input
                      name={`seg${i}_airline`}
                      list="airlines"
                      defaultValue={s?.airline ?? ""}
                    />
                  </Field>
                  <Field label="Dari">
                    <Input
                      name={`seg${i}_from`}
                      defaultValue={s?.from ?? ""}
                      placeholder="CGK"
                      maxLength={3}
                      className="uppercase"
                    />
                  </Field>
                  <Field label="Ke">
                    <Input
                      name={`seg${i}_to`}
                      defaultValue={s?.to ?? ""}
                      placeholder="JED"
                      maxLength={3}
                      className="uppercase"
                    />
                  </Field>
                  <div className="col-span-2">
                    <Field label="Berangkat (waktu lokal)">
                      <Input
                        name={`seg${i}_depart`}
                        type="datetime-local"
                        defaultValue={s?.depart ?? ""}
                      />
                    </Field>
                  </div>
                  <div className="col-span-2">
                    <Field label="Tiba (waktu lokal)">
                      <Input
                        name={`seg${i}_arrive`}
                        type="datetime-local"
                        defaultValue={s?.arrive ?? ""}
                      />
                    </Field>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
        <div className="mt-3">
          <Field label="Bagasi" hint="Contoh: 2 x 23 kg + kabin 7 kg">
            <Input name="baggage" defaultValue={b?.baggage ?? ""} />
          </Field>
        </div>
      </fieldset>
      <Field label="Catatan">
        <Textarea
          name="notes"
          defaultValue={b?.notes ?? ""}
          placeholder="Bagasi, permintaan khusus..."
        />
      </Field>
      <SubmitButton className="w-full">
        {b ? "Simpan perubahan" : "Buat booking"}
      </SubmitButton>
    </>
  );
}
