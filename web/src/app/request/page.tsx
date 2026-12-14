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
      top="Request tiket."
      bottom="Jakarta ⇄ Kairo."
      lead="Isi kebutuhanmu, kami bandingkan beberapa maskapai dan kirim penawaran harga terbaru lewat WhatsApp."
      photo="wing"
      chips={["Multi-maskapai", "Kursi bisa di-HOLD", "E-ticket via WhatsApp"]}
    >
      {sp.error && (
        <p
          role="alert"
          className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-100"
        >
          Cek lagi nama, nomor WA, rute, dan tanggal.
        </p>
      )}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-20">
        <form action={submitRequest} className="[&>input+section]:border-t-0 [&>input+section]:pt-0">
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            className="hidden"
            aria-hidden
          />

          <Panel title="Kontak" sub="Penawaran dikirim ke nomor ini.">
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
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

          <Panel title="Perjalanan" sub="Tanggal boleh fleksibel.">
            <div className="space-y-3 sm:space-y-4">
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
                      className="cursor-pointer rounded-xl px-3 py-2.5 ring-1 sm:px-4 sm:py-3.5 ring-ink/30 transition has-[:checked]:bg-brand-100 has-[:checked]:ring-2 has-[:checked]:ring-navy has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy"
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
                      <span className="mt-0.5 block whitespace-nowrap text-sm font-semibold sm:text-base">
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
            title="Preferensi"
            sub="Bantu kami memilihkan yang paling pas."
          >
            <div className="space-y-3 sm:space-y-4">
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
                      className="grid min-h-11 cursor-pointer place-items-center rounded-xl px-2 py-1.5 sm:min-h-12 sm:px-3 sm:py-2 text-center text-sm ring-1 ring-ink/30 transition has-[:checked]:bg-navy has-[:checked]:font-semibold has-[:checked]:text-white has-[:checked]:ring-navy has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy"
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
              <label className="flex cursor-pointer items-start gap-3 border-y border-ink/15 py-3 sm:py-4">
                <input
                  type="checkbox"
                  name="wantsVoa"
                  defaultChecked={q("voa") === "1"}
                  className="mt-1 h-4 w-4 accent-brand-600"
                />
                <span className="text-sm">
                  <span className="font-semibold">
                    Sekalian Visa on Arrival Mesir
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

          <div className="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-sm text-ink/65">
              <Icon name="shield" size={18} />
              <span>
                Dipakai untuk mencarikan tiketmu. Baca{" "}
                <Link href="/privasi" className="underline underline-offset-2">
                  Kebijakan Privasi
                </Link>
                .
              </span>
            </p>
            <SubmitButton className="w-full sm:w-auto sm:px-8">
              Kirim request
            </SubmitButton>
          </div>
        </form>

        <aside className="max-lg:border-t max-lg:border-ink/15 max-lg:pt-5 lg:sticky lg:top-6 lg:self-start">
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
          <p className="mt-3 text-sm text-ink/70">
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
