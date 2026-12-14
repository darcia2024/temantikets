import { redirect } from "next/navigation";
import { Panel, PublicShell } from "@/components/public-shell";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input } from "@/components/ui";

export const metadata = {
  title: "Lacak Order",
  description:
    "Cek status order Visa Munakhabat Mesir atau tiket yang sudah issued.",
};

async function go(formData: FormData) {
  "use server";
  const code = String(formData.get("kode") ?? "")
    .trim()
    .toUpperCase();
  redirect(`/lacak/${encodeURIComponent(code || "-")}`);
}

const kinds = [
  {
    title: "Visa Munakhabat Mesir",
    body: "Dokumen, DP, OK to Board, sampai dijemput Mandub di gate.",
    code: "VOA-DES26-003",
  },
  {
    title: "Tiket pesawat",
    body: "Setelah tiket issued: berangkat sampai perjalanan selesai.",
    code: "TIKET-DES26-007",
  },
];

export default function LacakForm() {
  return (
    <PublicShell
      top="Lacak order."
      bottom="Pantau tanpa perlu chat."
      lead="Masukkan kode order dari pesan WhatsApp Temantiket."
      photo="cgk"
    >
      <div className="grid gap-6 lg:grid-cols-2 lg:gap-20">
        <Panel title="Kode order">
          <form action={go} className="space-y-3 sm:space-y-4">
            <Field label="Kode" hint="Ada di pesan WhatsApp dari Temantiket.">
              <Input
                name="kode"
                placeholder="VOA-DES26-003"
                required
                autoCapitalize="characters"
                className="uppercase tracking-wide tabular-nums"
              />
            </Field>
            <SubmitButton className="w-full">Lacak</SubmitButton>
          </form>
        </Panel>
        <div className="divide-y divide-ink/15 border-t border-ink/15 lg:border-t-0">
          {kinds.map((k) => (
            <div
              key={k.title}
              className="py-4 lg:first:pt-0"
            >
              <p className="font-semibold leading-tight sm:text-lg">{k.title}</p>
              <p className="mt-0.5 text-sm text-ink/65 sm:mt-1 sm:leading-relaxed">
                {k.body}
              </p>
              <p className="mt-1 text-sm tabular-nums text-ink/75">
                Contoh kode: {k.code}
              </p>
            </div>
          ))}
        </div>
      </div>
    </PublicShell>
  );
}
