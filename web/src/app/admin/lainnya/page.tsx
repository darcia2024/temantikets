import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Card,
  Field,
  Input,
  PageHeader,
  SectionTitle,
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

export const metadata = { title: "Lainnya" };

async function logout() {
  "use server";
  await requireOwner();
  await destroySession();
  redirect("/login");
}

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
      <PageHeader title="Lainnya" />
      <Flash sp={sp} />
      <Card className="divide-y divide-gray-100 p-0">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="block px-4 py-3 hover:bg-gray-50"
          >
            <p className="font-medium">{l.title}</p>
            <p className="text-sm text-gray-500">{l.sub}</p>
          </Link>
        ))}
      </Card>

      <div id="data-contoh" className="scroll-mt-20" />
      <SectionTitle>Data contoh</SectionTitle>
      <Card className="space-y-3 text-sm">
        <p className="text-ink/65">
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
        <p className="text-xs text-ink/45">
          Hapus data contoh sebelum mulai mencatat order asli, supaya laporan
          dan KPI bersih.
        </p>
      </Card>

      <SectionTitle>Link untuk dibagikan</SectionTitle>
      <Card className="space-y-3 text-sm">
        <div>
          <p className="font-medium">Form request tiket (untuk customer)</p>
          <a
            className="break-all text-brand-600 underline"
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
              className="break-all text-brand-600 underline"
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
            className="break-all text-brand-600 underline"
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
            className="break-all text-brand-600 underline"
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
      </Card>

      <SectionTitle>Akun member, link bayar & poin</SectionTitle>
      <Card>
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
      </Card>

      <SectionTitle>Penawaran, agen & testimoni</SectionTitle>
      <Card>
        <form action={updateOfferSettings} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Paket hemat: potongan VOA ($/orang)"
              hint="Untuk yang beli tiket di Temantiket juga."
            >
              <Input
                name="bundleVoaDiscountUsd"
                inputMode="decimal"
                defaultValue={settings.offers.bundleVoaDiscountUsd}
              />
            </Field>
            <Field label="Harga tiket void (Rp)">
              <Input
                name="voidTicketIdr"
                inputMode="numeric"
                defaultValue={settings.offers.voidTicketIdr}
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
      </Card>

      <SectionTitle>Tarif VOA</SectionTitle>
      <Card className="text-sm">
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
      </Card>

      <form action={logout} className="mt-8">
        <SubmitButton variant="secondary" className="w-full">
          Keluar
        </SubmitButton>
      </form>
    </>
  );
}
