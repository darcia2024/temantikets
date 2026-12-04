import Link from "next/link";
import { redirect } from "next/navigation";
import {
  HelpCard,
  Icon,
  Panel,
  PublicShell,
  Steps,
} from "@/components/public-shell";
import { getDb, schema } from "@/db";
import { SubmitButton } from "@/components/submit-button";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { nextCode } from "@/lib/codes";
import { int, str } from "@/lib/form";
import { normalizeReferralCode } from "@/lib/member";
import { normalizeWa } from "@/lib/phone";
import { todayWib } from "@/lib/time";
import { trackServer } from "@/lib/analytics-server";
import { cookies } from "next/headers";

export const metadata = {
  title: "Request tiket CGK - CAI",
  description:
    "Kirim kebutuhan tiket Jakarta - Kairo, Temantiket carikan opsi maskapai terbaik.",
};

async function submitRequest(formData: FormData) {
  "use server";
  // Honeypot: real people never fill this hidden field.
  if (str(formData, "website")) redirect("/request/terkirim");
  const wa = normalizeWa(str(formData, "wa"));
  const name = str(formData, "name");
  const departDate = str(formData, "departDate");
  const route = str(formData, "route");
  if (
    !wa ||
    !name ||
    !departDate ||
    !route ||
    !["CGK-CAI", "CAI-CGK"].includes(route)
  )
    redirect("/request?error=1");
  const priority = str(formData, "priority") ?? "termurah";
  const db = await getDb();
  const code = await db.transaction(async (tx) => {
    const code = await nextCode(tx, "REQ");
    await tx.insert(schema.ticketRequests).values({
      code,
      name: name.slice(0, 120),
      wa,
      route,
      departDate,
      returnDate: str(formData, "returnDate"),
      flexDays: Math.min(Math.max(int(formData, "flexDays", 0), 0), 14),
      pax: Math.min(Math.max(int(formData, "pax", 1), 1), 99),
      priority: ["termurah", "bagasi", "tercepat", "maskapai"].includes(
        priority,
      )
        ? priority
        : "termurah",
      wantsVoa: formData.get("wantsVoa") === "on",
      notes: str(formData, "notes")?.slice(0, 1000) ?? null,
      referralCode: normalizeReferralCode(str(formData, "ref")),
    });
    return code;
  });
  await trackServer("Request terkirim", {
    agen: normalizeReferralCode(str(formData, "ref")),
    voa: formData.get("wantsVoa") === "on",
  });
  redirect(`/request/terkirim?kode=${code}`);
}

export default async function RequestPage({
  searchParams,
}: PageProps<"/request">) {
  const sp = await searchParams;
  // ?ref= on this page wins; otherwise the code remembered from an agent's link (/?ref=CODE).
  const ref = normalizeReferralCode(
    typeof sp.ref === "string"
      ? sp.ref
      : ((await cookies()).get("tt_ref")?.value ?? null),
  );
  const today = todayWib();
  // Prefill from the search box on the landing page.
  const q = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const date = (k: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(q(k)) && q(k) >= today ? q(k) : undefined;
  const route = q("route") === "CAI-CGK" ? "CAI-CGK" : "CGK-CAI";
  const pax = Math.min(Math.max(parseInt(q("pax"), 10) || 1, 1), 99);
  return (
    <PublicShell
      eyebrow={<>Gratis · tanpa komitmen</>}
      top="Request tiket."
      bottom="Jakarta ⇄ Kairo."
      lead="Isi kebutuhanmu, kami bandingkan beberapa maskapai dan kirim penawaran harga terbaru lewat WhatsApp."
      chips={["Multi-maskapai", "Kursi bisa di-HOLD", "E-ticket via WhatsApp"]}
    >
      {sp.error && (
        <p
          role="alert"
          className="mb-4 rounded-2xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-100"
        >
          Cek lagi nama, nomor WA, rute, dan tanggal.
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <form action={submitRequest} className="space-y-5">
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            className="hidden"
            aria-hidden
          />

          <Panel
            icon="user"
            title="Kontak"
            sub="Penawaran dikirim ke nomor ini."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama">
                <Input
                  name="name"
                  required
                  autoComplete="name"
                  placeholder="Nama lengkap"
                />
              </Field>
              <Field label="Nomor WhatsApp" hint="Nomor Indonesia atau Mesir.">
                <Input
                  name="wa"
                  type="tel"
                  inputMode="tel"
                  required
                  autoComplete="tel"
                  placeholder="0812… / +20…"
                />
              </Field>
            </div>
          </Panel>

          <Panel icon="plane" title="Perjalanan" sub="Tanggal boleh fleksibel.">
            <div className="space-y-4">
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-ink/80">
                  Rute
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      v: "CGK-CAI",
                      from: "Jakarta",
                      to: "Kairo",
                      code: "CGK → CAI",
                    },
                    {
                      v: "CAI-CGK",
                      from: "Kairo",
                      to: "Jakarta",
                      code: "CAI → CGK",
                    },
                  ].map((r) => (
                    <label
                      key={r.v}
                      className="cursor-pointer rounded-2xl p-4 ring-1 ring-ink/10 transition has-[:checked]:bg-brand-50 has-[:checked]:ring-2 has-[:checked]:ring-brand-500"
                    >
                      <input
                        type="radio"
                        name="route"
                        value={r.v}
                        defaultChecked={route === r.v}
                        className="sr-only"
                      />
                      <span className="block text-xs text-ink/65">
                        {r.code}
                      </span>
                      <span className="mt-0.5 block font-semibold">
                        {r.from} → {r.to}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tanggal berangkat">
                  <Input
                    name="departDate"
                    type="date"
                    min={today}
                    defaultValue={date("departDate")}
                    required
                  />
                </Field>
                <Field label="Fleksibel">
                  <Select name="flexDays" defaultValue="3">
                    <option value="0">Tanggal pas</option>
                    <option value="3">± 3 hari</option>
                    <option value="7">± 1 minggu</option>
                  </Select>
                </Field>
                <Field
                  label="Tanggal pulang"
                  hint="Kosongkan kalau sekali jalan."
                >
                  <Input
                    name="returnDate"
                    type="date"
                    min={today}
                    defaultValue={date("returnDate")}
                  />
                </Field>
                <Field label="Jumlah orang">
                  <Input
                    name="pax"
                    type="number"
                    min={1}
                    max={99}
                    defaultValue={pax}
                    required
                  />
                </Field>
              </div>
            </div>
          </Panel>

          <Panel
            icon="star"
            title="Preferensi"
            sub="Bantu kami memilihkan yang paling pas."
          >
            <div className="space-y-4">
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-ink/80">
                  Yang paling penting
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { v: "termurah", l: "Harga termurah" },
                    { v: "bagasi", l: "Bagasi terbesar" },
                    { v: "tercepat", l: "Transit tersingkat" },
                    { v: "maskapai", l: "Maskapai tertentu" },
                  ].map((p) => (
                    <label
                      key={p.v}
                      className="cursor-pointer rounded-xl px-3 py-2.5 text-center text-sm ring-1 ring-ink/10 transition has-[:checked]:bg-ink has-[:checked]:font-medium has-[:checked]:text-white has-[:checked]:ring-ink"
                    >
                      <input
                        type="radio"
                        name="priority"
                        value={p.v}
                        defaultChecked={p.v === "termurah"}
                        className="sr-only"
                      />
                      {p.l}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-brand-50/60 p-4 ring-1 ring-brand-100">
                <input
                  type="checkbox"
                  name="wantsVoa"
                  defaultChecked={q("voa") === "1"}
                  className="mt-1 h-4 w-4 accent-brand-600"
                />
                <span className="text-sm">
                  <span className="font-medium">
                    Sekalian VOA Mesir Express
                  </span>
                  <span className="block text-ink/65">
                    OK to Board + dijemput Mandub di gate Bandara Kairo. Ada
                    potongan paket hemat.
                  </span>
                </span>
              </label>
              <Field label="Catatan">
                <Textarea
                  name="notes"
                  placeholder="Maba / mahasiswa lama, maskapai favorit, bagasi tambahan..."
                />
              </Field>
              <Field label="Kode ajakan / agen (opsional)">
                <Input
                  name="ref"
                  defaultValue={ref ?? ""}
                  className="uppercase"
                  autoCapitalize="characters"
                  maxLength={12}
                  placeholder="Contoh: AHMAD7K2"
                />
              </Field>
            </div>
          </Panel>

          <div className="flex flex-col gap-3 rounded-3xl bg-white p-5 ring-1 ring-ink/5 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-sm text-ink/65">
              <Icon name="shield" size={18} />
              Data hanya dipakai untuk mencarikan tiketmu.
            </p>
            <SubmitButton className="w-full sm:w-auto sm:px-8">
              Kirim request
            </SubmitButton>
          </div>
        </form>

        <aside className="space-y-5 lg:sticky lg:top-6 lg:self-start">
          <Panel title="Setelah kamu kirim">
            <Steps
              items={[
                {
                  title: "Kami cek tanggalmu",
                  body: "Membandingkan beberapa maskapai, langsung maupun transit.",
                },
                {
                  title: "Penawaran via WhatsApp",
                  body: "Jam terbang, transit, bagasi, dan harga terbaru.",
                },
                {
                  title: "Booking & HOLD",
                  body: "Kursi ditahan sampai batas bayar. Dapat link bayar.",
                },
                {
                  title: "Tiket terbit",
                  body: "E-ticket PDF dikirim ke WA dan tersimpan di akunmu.",
                },
              ]}
            />
          </Panel>
          <HelpCard
            title="Lebih suka langsung chat?"
            body="Kirim rute dan tanggalmu, kami balas secepatnya."
            waText="Assalamualaikum Temantiket, saya mau tanya tiket CGK - CAI."
          />
          <p className="px-1 text-center text-xs text-ink/60">
            Sudah punya order?{" "}
            <Link href="/lacak" className="underline">
              Lacak di sini
            </Link>
          </p>
        </aside>
      </div>
    </PublicShell>
  );
}
