import Link from "next/link";
import { Check, Panel, PublicShell, Steps } from "@/components/public-shell";
import { WaButton } from "@/components/ui";
import { ORDER_CODE } from "@/lib/codes";
import { waLink } from "@/lib/wa";

export const metadata = { title: "Request terkirim" };

export default async function SentPage({
  searchParams,
}: PageProps<"/request/terkirim">) {
  const sp = await searchParams;
  const code =
    typeof sp.kode === "string" && ORDER_CODE.request.test(sp.kode)
      ? sp.kode
      : null;
  const ownerWa = process.env.OWNER_WA || "6281311506025";
  return (
    <PublicShell
      top="Request terkirim."
      bottom="Kami segera carikan."
      lead="Penawaran dikirim lewat WhatsApp. Biar lebih cepat, kabari kami sekarang."
      photo="wing"
    >
      <div className="grid gap-2 sm:gap-5 lg:grid-cols-2">
        <Panel>
          <div className="flex flex-col items-center text-center">
            <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-300 text-navy">
              <Check size={24} />
            </span>
            <p className="mt-2.5 text-xl font-bold sm:mt-4 sm:text-2xl tracking-[-0.022em]">
              Terima kasih!
            </p>
            {code && (
              <p className="mt-2 text-sm text-ink/65">
                Kode request
                <span className="mt-1 block rounded-xl bg-canvas px-4 py-2 tabular-nums text-lg font-semibold tracking-wider text-ink">
                  {code}
                </span>
              </p>
            )}
            {code && (
              <div className="mt-3 sm:mt-5">
                <WaButton
                  href={waLink(
                    ownerWa,
                    `Assalamualaikum Temantiket, saya baru kirim request tiket. Kode: ${code}`,
                  )}
                >
                  Lanjut chat di WhatsApp
                </WaButton>
              </div>
            )}
          </div>
        </Panel>
        <Panel title="Yang terjadi berikutnya">
          <Steps
            items={[
              {
                title: "Kami cek maskapai untuk tanggalmu",
                body: "Biasanya di hari yang sama.",
              },
              {
                title: "Penawaran dikirim lewat WhatsApp",
                body: "Pilih yang paling pas, lalu kursi kami tahan.",
              },
              {
                title: "Bayar lewat link bayar",
                body: "Bisa diteruskan ke orang tua. E-ticket terbit setelah lunas.",
              },
            ]}
          />
        </Panel>
      </div>
      <p className="mt-6 text-center text-sm text-ink/65">
        <Link href="/" className="underline">
          Kembali ke beranda
        </Link>
      </p>
    </PublicShell>
  );
}
