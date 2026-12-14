import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import {
  HelpCard,
  Icon,
  Panel,
  PublicShell,
  Steps,
} from "@/components/public-shell";
import { PublicFlash } from "@/components/public-flash";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Textarea } from "@/components/ui";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/action";
import { fmtCommission } from "@/lib/agents";
import { str } from "@/lib/form";
import { normalizeWa } from "@/lib/phone";
import { DEFAULT_SETTINGS, getSettings } from "@/lib/settings";
import { todayWib } from "@/lib/time";
export const metadata = {
  title: "Jadi agen Temantiket",
  description:
    "Dapat komisi dari setiap tiket CGK - CAI dan Visa Munakhabat Mesir yang kamu bantu jual.",
};

async function daftar(formData: FormData) {
  "use server";
  // Honeypot: real people never fill this hidden field.
  if (str(formData, "website")) redirect("/agen?ok=agen_terkirim");
  const name = str(formData, "name")?.slice(0, 120);
  const wa = normalizeWa(str(formData, "wa"));
  const bank = str(formData, "bank")?.slice(0, 200);
  if (!name || !wa || !bank) redirect("/agen?error=agen_data");
  const about = [
    str(formData, "city") && `Domisili/kampus: ${str(formData, "city")}`,
    str(formData, "notes"),
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 600);
  const db = await getDb();
  const existing = await db.query.customers.findFirst({
    where: eq(schema.customers.wa, wa),
  });
  if (existing?.agentStatus === "aktif" || existing?.agentStatus === "menunggu")
    redirect("/agen?error=agen_sudah");
  const note = `[Daftar agen ${todayWib()}]${about ? `\n${about}` : ""}`;
  if (existing) {
    await db
      .update(schema.customers)
      .set({
        agentStatus: "menunggu",
        agentBank: bank,
        notes: existing.notes ? `${existing.notes}\n${note}` : note,
      })
      .where(eq(schema.customers.id, existing.id));
    await audit(
      "customer",
      existing.id,
      "agent:daftar",
      { agentStatus: existing.agentStatus },
      { agentStatus: "menunggu" },
      "customer",
    );
  } else {
    const [c] = await db
      .insert(schema.customers)
      .values({
        name,
        wa,
        source: "agen",
        agentStatus: "menunggu",
        agentBank: bank,
        notes: note,
      })
      .returning();
    await audit(
      "customer",
      c.id,
      "agent:daftar",
      null,
      { agentStatus: "menunggu" },
      "customer",
    );
  }
  redirect("/agen?ok=agen_terkirim");
}

export default async function AgenPage({ searchParams }: PageProps<"/agen">) {
  const sp = await searchParams;
  let rules = DEFAULT_SETTINGS.agent;
  try {
    rules = (await getSettings()).agent;
  } catch {}
  const perks = [
    {
      v: fmtCommission(rules.ticketReturnIdr, "IDR"),
      l: "per penumpang tiket pulang-pergi",
    },
    {
      v: fmtCommission(rules.ticketOnewayIdr, "IDR"),
      l: "per penumpang tiket sekali jalan",
    },
    {
      v: fmtCommission(rules.voaPerPaxUsd, "USD"),
      l: "per orang Visa Munakhabat Mesir",
    },
  ];
  return (
    <PublicShell
      top="Jadi agen."
      bottom="Dapat komisi tiap order."
      lead="Cocok untuk Masisir, pengurus kekeluargaan, atau siapa saja yang sering ditanya soal tiket dan VOA. Kamu cukup bagikan link; kami yang urus semuanya."
      chips={[
        "Harga customer tetap normal",
        "Saldo bisa dicek di akun",
        "Dicairkan ke rekeningmu",
      ]}
      photo="skyline"
    >
      <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
        {perks.map((p, i) => (
          <div
            key={p.l}
            className={`rounded-2xl p-3 text-navy sm:rounded-3xl sm:p-7 ${["bg-brand-300", "bg-brand-200", "bg-brand-100"][i]}`}
          >
            <p className="text-[1.0625rem] font-bold tracking-[-0.03em] sm:text-3xl sm:tracking-[-0.022em]">{p.v}</p>
            <p className="mt-0.5 text-xs leading-snug sm:mt-1 sm:text-sm">{p.l}</p>
          </div>
        ))}
      </div>

      <div className="mt-2 grid gap-2 sm:mt-5 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <PublicFlash sp={sp} />
          <Panel
            title="Daftar jadi agen"
            sub="Kami cek dan kabari lewat WhatsApp."
          >
            <form action={daftar} className="space-y-3 sm:space-y-4">
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                aria-hidden
              />
              <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                <Field label="Nama lengkap">
                  <Input name="name" required autoComplete="name" />
                </Field>
                <Field
                  label="Nomor WhatsApp"
                  hint="Nomor Indonesia atau Mesir."
                >
                  <Input
                    name="wa"
                    type="tel"
                    inputMode="tel"
                    required
                    autoComplete="tel"
                  />
                </Field>
              </div>
              <Field label="Domisili / kampus">
                <Input name="city" placeholder="Kairo, Al-Azhar / Jakarta" />
              </Field>
              <Field
                label="Rekening untuk pencairan komisi"
                hint="Bank, nomor rekening, atas nama."
              >
                <Input
                  name="bank"
                  required
                  placeholder="BSI 1234567890 a.n. Ahmad"
                />
              </Field>
              <Field label="Cerita singkat (opsional)">
                <Textarea
                  name="notes"
                  placeholder="Pengurus kekeluargaan, punya grup WA maba, dll."
                />
              </Field>
              <SubmitButton className="w-full">Daftar jadi agen</SubmitButton>
            </form>
          </Panel>
          <p className="my-2 flex items-start gap-2 px-2 sm:mb-0 sm:mt-4 sm:px-1 text-xs leading-relaxed text-ink/65">
            <Icon name="shield" size={16} />
            Komisi dibayar Temantiket, bukan dari customer. Komisi tiket yang
            direfund ditarik kembali.
          </p>
        </div>
        <aside className="space-y-2 sm:space-y-5">
          <Panel title="Cara kerjanya">
            <Steps
              items={[
                {
                  title: "Daftar & disetujui",
                  body: "Kami kirim link dan kode agenmu lewat WhatsApp.",
                },
                {
                  title: "Bagikan link",
                  body: "Customer yang pesan lewat link/kodemu tercatat sebagai customermu.",
                },
                {
                  title: "Komisi masuk otomatis",
                  body: "Tiket saat issued, VOA saat lunas. Cek saldonya di akun.",
                },
                {
                  title: "Cairkan",
                  body: "Minta lewat WhatsApp, kami transfer ke rekeningmu.",
                },
              ]}
            />
          </Panel>
          <HelpCard
            title="Mau tanya dulu?"
            body="Tanyakan apa saja soal program agen."
            waText="Assalamualaikum Temantiket, saya mau tanya soal program agen."
          />
        </aside>
      </div>
    </PublicShell>
  );
}
