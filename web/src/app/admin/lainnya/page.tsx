import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Field,
  Input,
  PageHeader,
  Textarea,
} from "@/components/ui";
import { Flash } from "@/components/flash";
import { Setting } from "@/components/setting-panel";
import { SubmitButton } from "@/components/submit-button";
import {
  updateMemberSettings,
  updateOfferSettings,
} from "@/app/admin/kas/actions";
import { destroySession, requireOwner } from "@/lib/auth";
import { darConnected } from "@/lib/dar-queue";
import { darUrl, lastDarSync } from "@/lib/dar-sync";
import { demoCount } from "@/lib/demo";
import { getSettings } from "@/lib/settings";
import { getSignature } from "@/lib/invoice-sign";
import { PhotoInput } from "@/components/photo-input";
import { updateContact, updateDar, updateFaqs, updateInvoice, updateRules, updateTariff } from "./actions";
import { clearDemoData, fillDemoData } from "../demo-actions";
import { gameUse } from "@/lib/games";
import { fmtMoney } from "@/lib/money";
import { fmtDateTime, todayWib } from "@/lib/time";
import { appUrl } from "@/lib/wa";

export const metadata = { title: "Pengaturan" };

async function logout() {
  "use server";
  await requireOwner();
  await destroySession();
  redirect("/login");
}

const sections = [
  ["kontak", "Kontak"],
  ["tarif", "Tarif VOA"],
  ["waktu", "Batas dan lama proses"],
  ["invoice", "Invoice"],
  ["rekening", "Rekening, poin, permainan"],
  ["harga", "Harga, komisi, testimoni"],
  ["faq", "Pertanyaan umum"],
  ["dar", "DAR Invoices"],
] as const;
const jump =
  "py-1.5 font-semibold text-brand-700 underline decoration-brand-300 decoration-2 underline-offset-4";

// The phone menu has these too, so there they are left out.
const links = [
  {
    href: "/admin/import",
    title: "Import kontak lama",
    sub: "Dari file .vcf HP atau spreadsheet",
  },
  {
    href: "/admin/audit",
    title: "Audit log",
    sub: "Siapa mengubah apa dan kapan",
  },
];

export default async function MorePage({
  searchParams,
}: PageProps<"/admin/lainnya">) {
  const sp = await searchParams;
  const [settings, demo, dar, signature] = await Promise.all([
    getSettings(),
    demoCount(),
    lastDarSync(),
    getSignature(),
  ]);
  const { business } = settings;
  // Always a spare line to add a tariff.
  const tierRows = [
    ...settings.voaTiers,
    ...Array<null>(Math.max(1, 4 - settings.voaTiers.length)).fill(null),
  ];
  const mandubToken = process.env.MANDUB_TOKEN;
  const use = await gameUse(`${todayWib().slice(0, 7)}-01`);
  return (
    <>
      <PageHeader title="Pengaturan" note="Kontak, harga, aturan, dan tulisan yang tampil di website." />
      <Flash sp={sp} />
      <ul className="mb-7 hidden gap-8 lg:flex">
        {links.map((l) => (
          <li key={l.href} className="flex-1">
            <Link
              href={l.href}
              className="flex items-center justify-between gap-4 py-3 hover:text-brand-700 lg:rounded-2xl lg:bg-brand-50 lg:p-5 lg:hover:bg-brand-100"
            >
              <span>
                <span className="block font-semibold">{l.title}</span>
                <span className="block text-sm text-ink/70">{l.sub}</span>
              </span>
              <span aria-hidden className="text-xl text-ink/40">›</span>
            </Link>
          </li>
        ))}
      </ul>

      <nav aria-label="Bagian pengaturan" className="mb-6 hidden flex-wrap gap-x-5 gap-y-1 text-sm lg:flex">
        {sections.map(([id, label]) => (
          <a key={id} href={`#${id}`} className={jump}>
            {label}
          </a>
        ))}
        <Link href="/admin/kas" className={jump}>
          Kurs dan modal VOA
        </Link>
      </nav>

      <Setting id="kontak" title="Kontak" note="Tombol WhatsApp dan Instagram di semua halaman website.">
        <form action={updateContact} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nomor WhatsApp" hint="Semua tombol chat di website menuju nomor ini.">
              <Input name="ownerWa" type="tel" required defaultValue={`+${business.ownerWa}`} />
            </Field>
            <Field label="Instagram" hint="Kosongkan kalau tidak mau ditampilkan.">
              <Input name="instagram" defaultValue={business.instagram} placeholder="temantiket.co" />
            </Field>
          </div>
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </form>
      </Setting>

      <Setting
        id="tarif"
        title="Tarif VOA"
        note="Dipakai di website dan hitungan order baru. Order lama tetap memakai tarif waktu dibuat."
      >
        <form action={updateTariff} className="space-y-3">
          <div className="space-y-2">
            <div className="grid grid-cols-[4.5rem_5.5rem_minmax(0,1fr)] gap-2 text-sm font-medium text-ink/80 sm:grid-cols-[7rem_7rem_minmax(0,1fr)] sm:gap-3">
              <span>Mulai (orang)</span>
              <span className="self-end">US$ / orang</span>
              <span className="self-end">Nama tarif</span>
            </div>
            {tierRows.map((t, i) => (
              <div
                key={i}
                className="grid grid-cols-[4.5rem_5.5rem_minmax(0,1fr)] gap-2 sm:grid-cols-[7rem_7rem_minmax(0,1fr)] sm:gap-3"
              >
                <Input
                  name="tierMin"
                  inputMode="numeric"
                  aria-label={`Tarif ${i + 1}: mulai berapa orang`}
                  defaultValue={t?.minPax ?? ""}
                />
                <Input
                  name="tierRate"
                  inputMode="decimal"
                  aria-label={`Tarif ${i + 1}: US$ per orang`}
                  defaultValue={t?.rateUsd ?? ""}
                />
                <Input
                  name="tierLabel"
                  maxLength={40}
                  aria-label={`Tarif ${i + 1}: nama`}
                  defaultValue={t?.label ?? ""}
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-ink/65">
            Tiap tarif berlaku sampai tarif berikutnya mulai. Harga kosong artinya nego. Kosongkan satu
            baris untuk menghapusnya.
          </p>
          <div className="grid gap-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
            <Field label="Tahun tarif">
              <Input name="tariffYear" inputMode="numeric" required defaultValue={business.tariffYear} />
            </Field>
            <Field label="Keterangan di bawah tarif">
              <Input name="allInNote" required maxLength={200} defaultValue={business.allInNote} />
            </Field>
          </div>
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </form>
      </Setting>

      <Setting
        id="waktu"
        title="Batas dan lama proses"
        note="Dipakai di website, halaman lacak, pesan WhatsApp, dan peringatan jadwal mepet."
      >
        <form action={updateRules} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="VOA paling lambat H-" hint="Hari kalender sebelum tiba.">
              <Input name="noticeDays" inputMode="numeric" required defaultValue={business.noticeDays} />
            </Field>
            <Field label="Visa Entry Student" hint="Berapa hari sampai visa jadi.">
              <Input name="studentDays" inputMode="numeric" required defaultValue={business.studentDays} />
            </Field>
            <Field label="OK to Board tercepat" hint="Hari kerja.">
              <Input name="otbMinDays" inputMode="numeric" required defaultValue={business.otbMinDays} />
            </Field>
            <Field label="OK to Board terlama" hint="Hari kerja.">
              <Input name="otbMaxDays" inputMode="numeric" required defaultValue={business.otbMaxDays} />
            </Field>
          </div>
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </form>
      </Setting>

      <Setting id="invoice" title="Invoice" note="Password dan isi invoice yang dilihat customer.">
        <form action={updateInvoice} className="space-y-3">
          <Field
            label="Password"
            hint="Ikut tertulis di pesan WhatsApp dan Salin link. Kosongkan kalau invoice boleh dibuka tanpa password."
          >
            <Input name="invoicePassword" maxLength={30} autoComplete="off" defaultValue={settings.invoicePassword} />
          </Field>
          <Field
            label="Namamu"
            hint="Tampil di bawah tanda tangan dan sebagai pemilik rekening (a.n.). Nomor rekeningnya diisi di Rekening dan poin."
          >
            <Input name="invoiceSigner" maxLength={80} autoComplete="off" defaultValue={settings.invoiceSigner} />
          </Field>
          <Field label="Keterangan" hint="Di bawah nama, satu keterangan per baris. Nomor WhatsApp ditambahkan sendiri.">
            <Textarea name="invoiceSignerInfo" rows={2} maxLength={200} defaultValue={settings.invoiceSignerInfo} />
          </Field>
          <Field label="Tanda tangan" hint="PNG transparan paling bagus. Foto di kertas putih polos juga bisa.">
            <PhotoInput name="invoiceSign" accept="image/png,image/jpeg,image/webp" />
          </Field>
          {signature && (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- a data URL */}
              <img src={signature} alt="Tanda tangan yang dipakai sekarang" className="h-20 max-w-48 rounded-lg bg-white object-contain p-2" />
              <label className="flex items-center gap-3 text-sm">
                <input type="checkbox" name="invoiceSignRemove" className="size-5 shrink-0" />
                Hapus tanda tangan
              </label>
            </div>
          )}
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="invoiceRupiah" defaultChecked={settings.invoiceRupiah} className="mt-0.5 size-5 shrink-0" />
            <span>
              <span className="font-medium">Tampilkan total rupiah dan kurs di invoice VOA</span>
              <span className="block text-ink/70">Kalau mati, customer cuma melihat harga dolar dan menanyakan nominal rupiahnya lewat WhatsApp.</span>
            </span>
          </label>
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </form>
      </Setting>

      <Setting id="rekening" title="Akun member, link bayar &amp; poin" note="Rekening transfer, aturan poin, dan permainan customer.">
        <div>
        <form action={updateMemberSettings} className="space-y-3">
          <Field
            label="Rekening untuk transfer"
            hint="Tampil di link bayar. Satu rekening per baris. Kosongkan kalau rekening hanya diberikan lewat chat."
          >
            <Textarea
              name="bankAccounts"
              rows={3}
              defaultValue={settings.bankAccounts}
              placeholder={
                "BSI 1234567890 a.n. Temantiket\nBCA 0987654321 a.n. ..."
              }
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="1 poin tiap margin (Rp)">
              <Input
                name="idrPerPoint"
                inputMode="numeric"
                defaultValue={settings.points.idrPerPoint}
              />
            </Field>
            <Field label="Nilai 1 poin (Rp)">
              <Input
                name="pointValueIdr"
                inputMode="numeric"
                defaultValue={settings.points.pointValueIdr}
              />
            </Field>
            <Field label="Poin VOA per orang">
              <Input
                name="voaPerPax"
                inputMode="numeric"
                defaultValue={settings.points.voaPerPax}
              />
            </Field>
            <Field label="Bonus ajak teman (poin)">
              <Input
                name="referralBonus"
                inputMode="numeric"
                defaultValue={settings.points.referralBonus}
              />
            </Field>
          </div>
          <p className="text-xs text-gray-500">
            Poin tiket masuk saat Issued, poin VOA saat Lunas, bonus ajak teman
            saat order pertama teman jadi. Refund menarik kembali poin tiketnya.
          </p>
          <div className="space-y-3 border-t border-ink/15 pt-4">
            <p className="font-semibold">Permainan di akun customer</p>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" name="gamesEnabled" defaultChecked={settings.games.enabled} className="mt-1" />
              Tampilkan menu Main
            </label>
            <Field
              label="Poin main paling banyak per hari"
              hint={`Per customer. ${settings.games.dailyMax} poin setara ${fmtMoney(settings.games.dailyMax * settings.points.pointValueIdr, "IDR")} potongan sehari. Isi 0 kalau mau main saja tanpa poin.`}
            >
              <Input name="gamesDailyMax" inputMode="numeric" defaultValue={settings.games.dailyMax} />
            </Field>
            <p className="text-sm text-ink/70">
              Bulan ini {use.players} customer main dan dapat {use.points} poin, setara{" "}
              {fmtMoney(use.points * settings.points.pointValueIdr, "IDR")}.
            </p>
          </div>
          <div className="space-y-3 border-t border-ink/15 pt-4">
            <p className="font-semibold">Hadiah kartu member</p>
            <p className="text-sm text-ink/70">
              Satu cap untuk tiap tiket issued dan tiap visa selesai, 16 cap satu kartu. Kosongkan nama hadiah untuk menghapusnya.
            </p>
            {[0, 1, 2, 3].map((i) => {
              const r = settings.cardRewards[i];
              return (
                <div key={i} className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3">
                  <Field label={i === 0 ? "Cap ke-" : ""}>
                    <Input name={`rewardStamps${i}`} inputMode="numeric" defaultValue={r?.stamps ?? ""} aria-label={`Hadiah ${i + 1}: cap ke-`} />
                  </Field>
                  <Field label={i === 0 ? "Hadiah" : ""}>
                    <Input name={`rewardPrize${i}`} defaultValue={r?.prize ?? ""} aria-label={`Hadiah ${i + 1}`} />
                  </Field>
                </div>
              );
            })}
          </div>
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </form>
        </div>
      </Setting>

      <Setting id="harga" title="Penawaran, agen &amp; testimoni" note="Harga layanan, komisi agen, dan testimoni di halaman depan.">
        <div>
        <form action={updateOfferSettings} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Harga tiket void (Rp)">
              <Input
                name="voidTicketIdr"
                inputMode="numeric"
                defaultValue={settings.offers.voidTicketIdr}
              />
            </Field>
            <Field label="Visa Entry Student (Rp, sudah ongkir)">
              <Input
                name="studentVisaIdr"
                inputMode="numeric"
                required
                defaultValue={settings.offers.studentVisaIdr}
              />
            </Field>
            <Field label="Komisi agen: tiket sekali jalan (Rp/penumpang)">
              <Input
                name="ticketOnewayIdr"
                inputMode="numeric"
                defaultValue={settings.agent.ticketOnewayIdr}
              />
            </Field>
            <Field label="Komisi agen: tiket pulang-pergi (Rp/penumpang)">
              <Input
                name="ticketReturnIdr"
                inputMode="numeric"
                defaultValue={settings.agent.ticketReturnIdr}
              />
            </Field>
            <Field label="Komisi agen: VOA ($/order, berapa pun orangnya)">
              <Input
                name="voaPerPaxUsd"
                inputMode="decimal"
                defaultValue={settings.agent.voaPerPaxUsd}
              />
            </Field>
            <Field
              label="Penumpang sebelum pakai website"
              hint="Ditambah jumlah dari data, tampil di halaman depan."
            >
              <Input
                name="travelersBefore"
                inputMode="numeric"
                defaultValue={settings.proof.travelersBefore}
              />
            </Field>
          </div>
          <Field
            label="Testimoni"
            hint="Satu per baris: Nama | keterangan | isi. Hanya pakai testimoni asli dengan izin orangnya."
          >
            <Textarea
              name="testimonials"
              rows={5}
              defaultValue={settings.proof.testimonials
                .map((t) => `${t.name} | ${t.info} | ${t.text}`)
                .join("\n")}
              placeholder={
                "Ahmad | Maba Al-Azhar 2026 | Dijemput Mandub tepat di gate, proses VOA cepat."
              }
            />
          </Field>
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </form>
        </div>
      </Setting>

      <Setting id="faq" title="Pertanyaan umum" note="Bagian Sering ditanya di halaman depan.">
        <form action={updateFaqs} className="space-y-3">
          <p className="text-sm text-ink/75">
            Tulis {"{batas}"}, {"{otb}"}, atau {"{visa}"} di jawaban supaya angkanya ikut Batas dan lama
            proses. Kosongkan pertanyaan dan jawaban untuk menghapus.
          </p>
          <div className="divide-y divide-ink/15 border-y border-ink/15">
            {[...settings.faqs, null, null].map((f, i) => (
              <details key={i} className="py-1">
                <summary className="cursor-pointer py-2 text-sm font-semibold">
                  {f?.q ?? "+ Pertanyaan baru"}
                </summary>
                <div className="space-y-3 pb-4 pt-1">
                  <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3">
                    <Field label="Urutan">
                      <Input name="faqOrder" inputMode="numeric" defaultValue={i + 1} />
                    </Field>
                    <Field label="Pertanyaan">
                      <Input name="faqQ" maxLength={200} defaultValue={f?.q ?? ""} />
                    </Field>
                  </div>
                  <Field label="Jawaban">
                    <Textarea name="faqA" rows={4} maxLength={1500} defaultValue={f?.a ?? ""} />
                  </Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Link tambahan (opsional)">
                      <Input name="faqHref" defaultValue={f?.more?.href ?? ""} placeholder="/visa-student" />
                    </Field>
                    <Field label="Tulisan link">
                      <Input name="faqLabel" maxLength={80} defaultValue={f?.more?.label ?? ""} />
                    </Field>
                  </div>
                </div>
              </details>
            ))}
          </div>
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </form>
      </Setting>

      <Setting
        id="dar"
        title="DAR Invoices"
        note="Invoice dan pembayaran di sini otomatis muncul di dashboard DAR."
      >
        {darConnected() ? (
          <form action={updateDar} className="space-y-3 text-sm">
            <p role="status" className={dar && !dar.ok ? "font-medium text-red-700" : "font-medium"}>
              {!dar
                ? "Tersambung, belum pernah mengirim."
                : dar.ok
                  ? `${dar.count} invoice terkirim ${fmtDateTime(new Date(dar.at))}.`
                  : `Gagal terkirim ${fmtDateTime(new Date(dar.at))}. ${dar.error}`}
            </p>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                name="darProfit"
                defaultChecked={settings.darProfit}
                className="mt-0.5 size-5 shrink-0 accent-brand-700"
              />
              <span>
                <span className="block font-medium">Kirim untung tiap order juga</span>
                <span className="block text-ink/70">
                  Kalau mati, untungnya diisi sendiri di DAR. Visa Entry Student selalu diisi di DAR karena
                  modalnya belum dicatat di sini.
                </span>
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <SubmitButton variant="secondary">Simpan dan kirim sekarang</SubmitButton>
              <a href={`${darUrl()}/dar`} target="_blank" rel="noopener" className={jump}>
                Buka DAR
              </a>
            </div>
          </form>
        ) : (
          <p className="text-sm">
            Belum tersambung. Isi <span className="font-medium">DAR_SYNC_SECRET</span> dengan kode yang sama di
            project Vercel Temantiket dan DAR, lalu deploy ulang keduanya.
          </p>
        )}
      </Setting>

      <Setting title="Link untuk dibagikan" note="Alamat yang lo kirim ke customer dan tim Kairo.">
        <div className="space-y-3 text-sm">
        <div>
          <p className="font-medium">Form request tiket (untuk customer)</p>
          <a
            className="break-all text-brand-700 underline"
            href="/request"
            target="_blank"
          >
            {appUrl("/request")}
          </a>
        </div>
        <div>
          <p className="font-medium">
            Papan Mandub (rahasia, hanya untuk tim Kairo)
          </p>
          {mandubToken ? (
            <a
              className="break-all text-brand-700 underline"
              href={`/mandub/${mandubToken}`}
              target="_blank"
            >
              {appUrl(`/mandub/${mandubToken}`)}
            </a>
          ) : (
            <p className="text-red-700">MANDUB_TOKEN belum diisi.</p>
          )}
        </div>
        <div>
          <p className="font-medium">Lacak Order VOA (untuk customer)</p>
          <a
            className="break-all text-brand-700 underline"
            href="/lacak"
            target="_blank"
          >
            {appUrl("/lacak")}
          </a>
          <p className="text-xs text-gray-500">
            Customer masukkan kode order (VOA-xxxx-xxxx). Link per order juga
            ikut di pesan konfirmasi VOA.
          </p>
        </div>
        <div>
          <p className="font-medium">Akun member (untuk customer)</p>
          <a
            className="break-all text-brand-700 underline"
            href="/akun"
            target="_blank"
          >
            {appUrl("/akun")}
          </a>
          <p className="text-xs text-gray-500">
            Customer masuk lewat link login yang lo kirim dari halaman customer
            (tombol &quot;Kirim link login via WA&quot;).
          </p>
        </div>
        </div>
      </Setting>

      <div id="data-contoh" className="scroll-mt-20" />
      <Setting title="Data contoh" note="Untuk melihat semua halaman terisi sebelum ada order asli.">
        <div className="space-y-3 text-sm">
        <p className="text-ink/75">
          Isi aplikasi dengan data contoh untuk melihat semua halaman terisi:
          ±25 customer, 3 agen, 20 tiket, 10 VOA, pembayaran 6 bulan, komisi,
          misi, request, dan bukti transfer. Semua bertanda{" "}
          <span className="font-medium">(contoh)</span> dan nomor WA fiktif,
          jadi tidak ada pesan yang nyasar.
        </p>
        <p className="font-medium">
          {demo > 0
            ? `Sekarang ada data contoh (${demo} customer).`
            : "Belum ada data contoh."}
        </p>
        <div className="flex flex-wrap gap-2">
          {demo === 0 ? (
            <form action={fillDemoData}>
              <SubmitButton>Isi data contoh</SubmitButton>
            </form>
          ) : (
            <form action={clearDemoData}>
              <SubmitButton
                variant="danger"
                confirm="Hapus semua data contoh? Data asli tidak tersentuh."
              >
                Hapus semua data contoh
              </SubmitButton>
            </form>
          )}
        </div>
        <p className="text-xs text-ink/60">
          Hapus data contoh sebelum mulai mencatat order asli, supaya laporan
          dan KPI bersih.
        </p>
        </div>
      </Setting>

      <Link href="/admin/kas" className="flex items-center justify-between gap-4 border-t border-ink/15 py-4 lg:hidden">
        <span>
          <span className="block text-base font-bold leading-tight">Kurs dan modal VOA</span>
          <span className="mt-1 block text-sm text-ink/70">Diisi di halaman Kas.</span>
        </span>
        <span aria-hidden className="text-xl text-ink/50">›</span>
      </Link>
      <form action={logout} className="border-t border-ink/15 pt-7">
        <SubmitButton variant="secondary" className="w-full sm:w-auto">
          Keluar
        </SubmitButton>
      </form>
    </>
  );
}
