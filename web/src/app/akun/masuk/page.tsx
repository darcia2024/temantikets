import { redirect } from "next/navigation";
import { Panel, Steps } from "@/components/public-shell";
import { PublicFlash } from "@/components/public-flash";
import { WaButton } from "@/components/ui";
import { getMember } from "@/lib/member";
import { siteInfo } from "@/lib/site-info";
import { waLink } from "@/lib/wa";

export const metadata = { title: "Masuk akun" };

export default async function AkunMasuk({
  searchParams,
}: PageProps<"/akun/masuk">) {
  if (await getMember()) redirect("/akun");
  const sp = await searchParams;
  const { ownerWa } = await siteInfo();
  return (
    <>
      <PublicFlash sp={sp} />
      <div className="grid gap-6 lg:gap-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel
          title="Cara masuk"
          sub="Tanpa password, lewat link dari WhatsApp."
        >
          <Steps
            items={[
              {
                title: "Chat Temantiket di WhatsApp",
                body: "Pakai nomor yang kamu pakai saat pesan.",
              },
              {
                title: "Kami kirim link login khusus untukmu",
                body: "Berlaku 7 hari, sekali pakai.",
              },
              {
                title: "Buka link itu, tekan Masuk",
                body: "Langsung masuk ke akunmu.",
              },
            ]}
          />
          <div className="mt-4 sm:mt-6">
            <WaButton
              href={waLink(
                ownerWa,
                "Assalamualaikum Temantiket, saya minta link login akun ya.",
              )}
            >
              Minta link login
            </WaButton>
          </div>
        </Panel>
        <ul className="divide-y divide-ink/15 border-t border-ink/15 lg:border-t-0">
          {[
            {
              t: "E-ticket & OK to Board",
              b: "Selalu ada saat dibutuhkan di bandara.",
            },
            {
              t: "Tagihan & link bayar",
              b: "Bisa diteruskan ke orang tua.",
            },
            {
              t: "Poin & ajak teman",
              b: "Potongan untuk pesanan berikutnya.",
            },
          ].map((x) => (
            <li
              key={x.t}
              className="py-3.5 lg:first:pt-0"
            >
              <p className="font-semibold leading-tight sm:text-lg">{x.t}</p>
              <p className="mt-0.5 text-sm text-ink/65 sm:mt-1">{x.b}</p>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
