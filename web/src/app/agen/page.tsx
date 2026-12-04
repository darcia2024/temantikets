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
import { trackServer } from "@/lib/analytics-server";

export const metadata = {
  title: "Jadi agen Temantiket",
  description:
    "Dapat komisi dari setiap tiket CGK - CAI dan VOA Mesir Express yang kamu bantu jual.",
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
  await trackServer("Daftar agen");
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
      l: "per orang VOA Mesir Express",
    },
  ];
  return (
    <PublicShell
      eyebrow={<>Program agen Temantiket</>}
      top="Jadi agen."
      bottom="Dapat komisi tiap order."
      lead="Cocok untuk Masisir, pengurus kekeluargaan, atau siapa saja yang sering ditanya soal tiket dan VOA. Kamu cukup bagikan link; kami yang urus semuanya."
      chips={[
        "Harga customer tetap normal",
        "Saldo bisa dicek di akun",
        "Dicairkan ke rekeningmu",
      ]}
      width="lg"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        {perks.map((p, i) => (
          <div
            key={p.l}
            className={`rounded-3xl p-5 ring-1 ${i === 0 ? "bg-ink text-white ring-ink" : "bg-white ring-ink/5"}`}
          >
            <p
              className={`text-xs ${i === 0 ? "text-white/85" : "text-ink/65"}`}
            >
              {p.l}
            </p>
            <p className="mt-2 text-3xl font-semibold tracking-tight">{p.v}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <PublicFlash sp={sp} />
          <Panel
            icon="user"
            title="Daftar jadi agen"
            sub="Kami cek dan kabari lewat WhatsApp."
          >
            <form action={daftar} className="space-y-4">
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                aria-hidden
              />
              <div className="grid gap-4 sm:grid-cols-2">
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
          <p className="mt-4 flex items-start gap-2 px-1 text-xs leading-relaxed text-ink/65">
            <Icon name="shield" size={16} />
            Komisi dibayar Temantiket, bukan dari customer. Komisi tiket yang
            direfund ditarik kembali.
          </p>
        </div>
        <aside className="space-y-5">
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
