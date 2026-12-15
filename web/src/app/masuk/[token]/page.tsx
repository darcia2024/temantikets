import { redirect } from "next/navigation";
import { Icon, Panel, PublicShell } from "@/components/public-shell";
import { SubmitButton } from "@/components/submit-button";
import { WaButton } from "@/components/ui";
import { consumeLoginToken, peekLoginToken } from "@/lib/member";
import { siteInfo } from "@/lib/site-info";
import { waLink } from "@/lib/wa";

export const metadata = { title: "Masuk", robots: { index: false } };

async function signIn(token: string) {
  "use server";
  const ok = await consumeLoginToken(token);
  redirect(ok ? "/akun" : "/akun/masuk?error=link");
}

// Opening the link only shows a button; the login happens on tap.
// WhatsApp fetches links for previews, which must not use them up.
export default async function MasukPage({
  params,
}: PageProps<"/masuk/[token]">) {
  const { token } = await params;
  const customer = await peekLoginToken(token);
  const { ownerWa } = await siteInfo();
  if (!customer) {
    return (
      <PublicShell
        top="Link tidak berlaku."
        bottom="Minta link baru."
        width="md"
        photo={null}
      >
        <Panel
          title="Link sudah dipakai atau kedaluwarsa"
          sub="Link masuk berlaku 7 hari dan hanya sekali pakai."
        >
          <WaButton
            href={waLink(
              ownerWa,
              "Assalamualaikum Temantiket, saya minta link login akun ya.",
            )}
          >
            Minta link baru via WhatsApp
          </WaButton>
        </Panel>
      </PublicShell>
    );
  }
  return (
    <PublicShell
      top={`Halo, ${customer.name.split(/\s+/)[0]}.`}
      bottom="Selamat datang di akunmu."
      width="md"
      photo={null}
    >
      <Panel>
        <ul className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: "doc" as const, t: "E-ticket & OK to Board" },
            { icon: "wallet" as const, t: "Sisa tagihan & bukti transfer" },
            { icon: "gift" as const, t: "Poin & kode ajakan" },
          ].map((x) => (
            <li
              key={x.t}
              className="flex items-center gap-3 py-1 text-sm"
            >
              <span className="text-brand-700">
                <Icon name={x.icon} />
              </span>
              {x.t}
            </li>
          ))}
        </ul>
        <form action={signIn.bind(null, token)} className="mt-6">
          <SubmitButton className="w-full py-3">Masuk ke akun</SubmitButton>
        </form>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-ink/60">
          <Icon name="shield" size={14} />
          Link ini hanya bisa dipakai sekali. Setelah masuk, buat PIN untuk masuk berikutnya.
        </p>
      </Panel>
    </PublicShell>
  );
}
