import { redirect } from "next/navigation";
import { Icon, Panel, Steps } from "@/components/public-shell";
import { PublicFlash } from "@/components/public-flash";
import { WaButton } from "@/components/ui";
import { getMember } from "@/lib/member";
import { waLink } from "@/lib/wa";

export const metadata = { title: "Masuk akun" };

export default async function AkunMasuk({
  searchParams,
}: PageProps<"/akun/masuk">) {
  if (await getMember()) redirect("/akun");
  const sp = await searchParams;
  const ownerWa = process.env.OWNER_WA || "6281311506025";
  return (
    <>
      <PublicFlash sp={sp} />
      <div className="grid gap-2 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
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
        <ul className="grid gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-1">
          {[
            {
              icon: "doc" as const,
              t: "E-ticket & OK to Board",
              b: "Selalu ada saat dibutuhkan di bandara.",
            },
            {
              icon: "wallet" as const,
              t: "Tagihan & link bayar",
              b: "Bisa diteruskan ke orang tua.",
            },
            {
              icon: "gift" as const,
              t: "Poin & ajak teman",
              b: "Potongan untuk pesanan berikutnya.",
            },
          ].map((x) => (
            <li
              key={x.t}
              className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 rounded-3xl bg-white p-4 sm:block sm:p-5"
            >
              <span className="row-span-2 grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <Icon name={x.icon} />
              </span>
              <p className="text-base font-bold leading-tight sm:mt-3 sm:text-lg">{x.t}</p>
              <p className="mt-0.5 text-sm text-ink/65 sm:mt-1">{x.b}</p>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
