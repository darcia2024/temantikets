import { redirect } from "next/navigation";
import { PublicFlash } from "@/components/public-flash";
import { getMember } from "@/lib/member";
import { siteInfo } from "@/lib/site-info";
import { waLink } from "@/lib/wa";
import { PinLogin } from "../pin";

export const metadata = { title: "Masuk akun" };

export default async function AkunMasuk({
  searchParams,
}: PageProps<"/akun/masuk">) {
  if (await getMember()) redirect("/akun");
  const sp = await searchParams;
  const { ownerWa } = await siteInfo();
  const ask = waLink(ownerWa, "Assalamualaikum Temantiket, saya minta link login akun ya.");
  return (
    <>
      <PublicFlash sp={sp} />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-20">
        <section aria-labelledby="masuk-pin">
          <h2 id="masuk-pin" className="text-xl font-bold tracking-[-0.022em] sm:text-2xl">
            Masuk pakai PIN
          </h2>
          <div className="mt-5">
            <PinLogin />
          </div>
        </section>
        <section aria-labelledby="belum-pin" className="border-t border-ink/15 pt-6 lg:border-t-0 lg:pt-0">
          <h2 id="belum-pin" className="text-lg font-bold">
            Belum punya PIN, atau lupa?
          </h2>
          <p className="mt-1 max-w-md text-sm leading-relaxed text-ink/75">
            Minta link masuk lewat WhatsApp. Setelah masuk lewat link itu, kamu langsung diminta membuat PIN
            baru. Berikutnya cukup no. member dan PIN.
          </p>
          <a
            href={ask}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brand-100 px-5 text-sm font-semibold text-navy transition-colors hover:bg-brand-200"
          >
            Minta link lewat WhatsApp
          </a>
        </section>
      </div>
    </>
  );
}
