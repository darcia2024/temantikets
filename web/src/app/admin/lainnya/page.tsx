import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import {
  Field,
  Input,
  PageHeader,
  Textarea,
} from "@/components/ui";
import { Flash } from "@/components/flash";
import { SubmitButton } from "@/components/submit-button";
import {
  updateMemberSettings,
  updateOfferSettings,
} from "@/app/admin/kas/actions";
import { destroySession, requireOwner } from "@/lib/auth";
import { demoCount } from "@/lib/demo";
import { getSettings } from "@/lib/settings";
import { clearDemoData, fillDemoData } from "../demo-actions";
import { appUrl } from "@/lib/wa";

export const metadata = { title: "Pengaturan" };

async function logout() {
  "use server";
  await requireOwner();
  await destroySession();
  redirect("/login");
}

/** One setting: what it is on the left, its controls on the right. */
function Setting({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-14 gap-y-4 border-t border-ink/15 py-7 lg:grid-cols-[18rem_minmax(0,44rem)] lg:py-9">
      <div>
        <h2 className="text-lg font-bold leading-tight">{title}</h2>
        <p className="mt-1 text-sm text-ink/70">{note}</p>
      </div>
      {children}
    </section>
  );
}

// The sidebar already lists the first six on a computer.
const links = [
  {
    href: "/admin/laporan",
    title: "Laporan",
    sub: "Penjualan & margin per maskapai, VOA, konversi, customer pasif",
  },
  {
    href: "/admin/kas",
    title: "Kas & pembayaran",
    sub: "Tunai EGP belum disetor, transaksi, kurs",
  },
  {
    href: "/admin/pantau",
    title: "Pantau",
    sub: "Pekerja (Mandub, kas tunai), kinerja agen, customer aktif & pasif",
  },
  {
    href: "/admin/agen",
    title: "Agen",
    sub: "Pendaftar baru, saldo komisi, catat pencairan",
  },
  {
    href: "/admin/supplier",
    title: "Supplier & deposit",
    sub: "Saldo konsolidator/agen, top up, mutasi",
  },
  {
    href: "/admin/request",
    title: "Request tiket dari website",
    sub: "Masuk dari form publik",
  },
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
  const [settings, demo] = await Promise.all([getSettings(), demoCount()]);
  const mandubToken = process.env.MANDUB_TOKEN;
  return (
    <>
      <PageHeader title="Pengaturan" note="Harga, poin, komisi, dan link yang dibagikan." />
      <Flash sp={sp} />
      <ul className="mb-7 divide-y divide-ink/10 lg:flex lg:gap-8 lg:divide-y-0">
        {links.map((l, i) => (
          <li key={l.href} className={i < 6 ? "lg:hidden" : "lg:flex-1"}>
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

      <Setting title="Akun member, link bayar &amp; poin" note="Rekening transfer dan aturan poin customer.">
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
          <SubmitButton variant="secondary">Simpan</SubmitButton>
        </form>
        </div>
      </Setting>

      <Setting title="Penawaran, agen &amp; testimoni" note="Harga layanan, komisi agen, dan testimoni di halaman depan.">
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
            <Field label="Komisi agen: VOA ($/orang)">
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

      <Setting title="Tarif VOA" note="Harga per orang menurut jumlah rombongan.">
        <div className="text-sm">
        {settings.voaTiers.map((t) => (
          <p key={t.label} className="flex justify-between py-1">
            <span>
              {t.label} (
              {t.maxPax == null
                ? `${t.minPax}+`
                : t.minPax === t.maxPax
                  ? t.minPax
                  : `${t.minPax}-${t.maxPax}`}{" "}
              orang)
            </span>
            <span className="font-medium">
              {t.rateUsd != null ? `$${t.rateUsd}/orang` : "Nego"}
            </span>
          </p>
        ))}
        </div>
      </Setting>

      <form action={logout} className="border-t border-ink/15 pt-7">
        <SubmitButton variant="secondary" className="w-full sm:w-auto">
          Keluar
        </SubmitButton>
      </form>
    </>
  );
}
