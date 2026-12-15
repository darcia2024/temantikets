import { PublicShell } from "@/components/public-shell";
import { getMember } from "@/lib/member";
import { getSettings } from "@/lib/settings";
import { logout } from "./actions";
import { PinSetup } from "./pin";
import { AkunBottomBar, AkunTabs } from "./tabs";

export const metadata = { robots: { index: false } };

const tabs = [
  { href: "/akun", label: "Order" },
  { href: "/akun/penumpang", label: "Penumpang" },
  { href: "/akun/poin", label: "Poin" },
];

export default async function AkunLayout({ children }: LayoutProps<"/akun">) {
  const member = await getMember();
  if (!member) {
    return (
      <PublicShell
        top="Akun Temantiket."
        bottom="Masuk pakai PIN."
        lead="Tiket, OK to Board, tagihan, penumpang, dan poin di satu tempat."
        photo={null}
      >
        {children}
      </PublicShell>
    );
  }
  // First visit after a WhatsApp link: the PIN comes before anything else.
  if (!member.pinHash) {
    return (
      <PublicShell
        top={`Halo, ${member.name.split(/\s+/)[0]}.`}
        bottom="Buat PIN dulu, ya."
        lead="Berikutnya cukup masuk pakai no. member dan PIN ini, tanpa minta link lagi."
        width="md"
        photo={null}
      >
        <div className="mx-auto max-w-sm py-2">
          <PinSetup />
          <p className="mt-6 text-center text-xs text-ink/65">
            Jangan pakai tanggal lahir atau angka berurutan. PIN tidak pernah diminta oleh tim Temantiket.
          </p>
        </div>
      </PublicShell>
    );
  }
  const { games } = await getSettings();
  const allTabs = [
    ...tabs,
    ...(games.enabled ? [{ href: "/akun/main", label: "Main" }] : []),
    ...(member.agentStatus ? [{ href: "/akun/agen", label: "Agen" }] : []),
    ...(member.agentStatus === "aktif"
      ? [{ href: "/akun/agen/order", label: "Tracking" }]
      : []),
  ];
  return (
    <PublicShell
      top={`Halo, ${member.name.split(/\s+/)[0]}.`}
      photo={null}
      sheet
      tabBar
      headerExtra={
        <div className="flex shrink-0 items-center gap-2">
          <AkunTabs tabs={allTabs} />
          <form action={logout}>
            <button
              aria-label="Keluar"
              className="grid h-10 w-10 place-items-center rounded-full bg-navy/35 text-white transition-[background-color,scale] hover:bg-navy/60 active:scale-95 sm:flex sm:h-11 sm:w-auto sm:px-5 sm:text-sm sm:font-semibold"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="sm:hidden">
                <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M16 17l5-5-5-5M21 12H9" />
              </svg>
              <span className="max-sm:hidden">Keluar</span>
            </button>
          </form>
        </div>
      }
    >
      {children}
      <AkunBottomBar tabs={allTabs} />
    </PublicShell>
  );
}
