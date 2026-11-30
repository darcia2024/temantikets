import Link from "next/link";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { Logo } from "@/components/logo";
import { PublicFlash } from "@/components/public-flash";
import { SubmitButton } from "@/components/submit-button";
import { Card, Field, Input, Textarea } from "@/components/ui";
import { getDb, schema } from "@/db";
import { audit } from "@/lib/action";
import { fmtCommission } from "@/lib/agents";
import { str } from "@/lib/form";
import { normalizeWa } from "@/lib/phone";
import { DEFAULT_SETTINGS, getSettings } from "@/lib/settings";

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
  const note = `[Daftar agen ${new Date().toISOString().slice(0, 10)}]${about ? `\n${about}` : ""}`;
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
      l: "per orang VOA Mesir Express",
    },
  ];
  return (
    <main className="min-h-dvh bg-[#f3f6f9] text-ink">
      <div className="mx-auto max-w-lg px-4 py-8">
        <Link href="/">
          <Logo size={30} />
        </Link>
        <h1 className="mt-8 text-4xl font-semibold leading-[1.1] tracking-tight">
          Jadi agen Temantiket.
          <br />
          <span className="text-ink/40">Dapat komisi tiap order.</span>
        </h1>
        <p className="mt-4 leading-relaxed text-ink/65">
          Cocok untuk Masisir, pengurus kekeluargaan, atau siapa saja yang
          sering ditanya soal tiket dan VOA. Kamu cukup bagikan link; kami yang
          urus pemesanan, pembayaran, dan tiketnya.
        </p>

        <div className="mt-6 grid gap-2 sm:grid-cols-3">
          {perks.map((p) => (
            <div
              key={p.l}
              className="rounded-2xl bg-white p-4 ring-1 ring-ink/5"
            >
              <p className="text-xl font-semibold text-brand-700">{p.v}</p>
              <p className="mt-1 text-xs leading-snug text-ink/55">{p.l}</p>
            </div>
          ))}
        </div>

        <ol className="mt-6 space-y-2 text-sm text-ink/70">
          {[
            "Daftar di bawah, kami cek lalu kirim link dan kode agenmu lewat WhatsApp.",
            "Bagikan link itu. Customer yang pesan lewat link/kodemu tercatat sebagai customermu.",
            "Komisi tiket masuk saat tiket issued, komisi VOA saat order lunas. Cek saldonya di akunmu.",
            "Minta pencairan lewat WhatsApp, kami transfer ke rekeningmu.",
          ].map((t, i) => (
            <li key={t} className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold text-white">
                {i + 1}
              </span>
              {t}
            </li>
          ))}
        </ol>

        <div className="mt-8">
          <PublicFlash sp={sp} />
          <Card>
            <form action={daftar} className="space-y-4">
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                aria-hidden
              />
              <Field label="Nama lengkap">
                <Input name="name" required autoComplete="name" />
              </Field>
              <Field label="Nomor WhatsApp" hint="Nomor Indonesia atau Mesir.">
                <Input
                  name="wa"
                  type="tel"
                  inputMode="tel"
                  required
                  autoComplete="tel"
                />
              </Field>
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
          </Card>
          <p className="mt-4 text-xs leading-relaxed text-ink/50">
            Harga untuk customer tetap sama dengan harga normal Temantiket.
            Komisi dibayar Temantiket, bukan dari customer. Komisi tiket yang
            direfund ditarik kembali.
          </p>
        </div>
      </div>
    </main>
  );
}
