import { redirect } from "next/navigation";
import { Icon, Panel, PublicShell } from "@/components/public-shell";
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
    icon: "gate" as const,
    title: "Visa Munakhabat Mesir",
    body: "Dokumen, DP, OK to Board, sampai dijemput Mandub di gate.",
    code: "VOA-DES26-003",
  },
  {
    icon: "plane" as const,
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
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Kode order">
          <form action={go} className="space-y-4">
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
        <div className="grid gap-3 sm:grid-cols-2">
          {kinds.map((k) => (
            <div key={k.title} className="rounded-3xl bg-white p-5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <Icon name={k.icon} />
              </span>
              <p className="mt-3 text-lg font-bold leading-tight">{k.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-ink/65">
                {k.body}
              </p>
              <p className="mt-3 inline-block rounded-lg bg-canvas px-2.5 py-1 tabular-nums text-xs text-ink/75">
                {k.code}
              </p>
            </div>
          ))}
        </div>
      </div>
    </PublicShell>
  );
}
