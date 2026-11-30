import type { AgentStep } from "@/lib/tracking";
import { SubmitButton } from "./submit-button";
import { Field, Textarea } from "./ui";

/** Form to post a tracking update. Owners choose who sees it; agents may also mark a light step. */
export function TrackingForm({
  action,
  steps = [],
  ownerControls = false,
}: {
  action: (formData: FormData) => void | Promise<void>;
  steps?: AgentStep[];
  ownerControls?: boolean;
}) {
  return (
    <form action={action} className="space-y-3">
      {steps.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium">
            Tandai langkah (opsional)
          </legend>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="step"
              value=""
              defaultChecked
              className="accent-brand-600"
            />
            Tidak, hanya kirim kabar
          </label>
          {steps.map((s) => (
            <label key={s.to} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="step"
                value={s.to}
                className="accent-brand-600"
              />
              {s.label}
            </label>
          ))}
        </fieldset>
      )}
      <Field
        label="Kabar"
        hint="Contoh: Dokumen paspor sudah lengkap, OTB sedang diproses. Jangan tulis nomor paspor atau rekening."
      >
        <Textarea
          name="message"
          rows={3}
          maxLength={1000}
          placeholder="Tulis kabar terbaru untuk customer…"
        />
      </Field>
      <Field
        label="Foto (opsional)"
        hint="Contoh: foto di bandara atau dokumen diterima. Maks 10 MB."
      >
        <input
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-brand-700"
        />
      </Field>
      {ownerControls && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="isPublic"
            defaultChecked
            className="h-4 w-4 accent-brand-600"
          />
          Tampilkan ke customer (Lacak & akun)
        </label>
      )}
      <SubmitButton>Kirim kabar</SubmitButton>
    </form>
  );
}
