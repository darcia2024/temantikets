import { PublicShell } from "@/components/public-shell";
import { getMember } from "@/lib/member";
import { getSettings } from "@/lib/settings";
import { logout } from "./actions";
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
        bottom="Masuk tanpa password."
        lead="Tiket, OK to Board, tagihan, penumpang, dan poin di satu tempat."
        photo="felucca"
      >
        {children}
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
            <button className="min-h-10 rounded-full bg-navy/35 px-4 sm:min-h-11 sm:px-5 text-sm font-semibold text-white transition-colors hover:bg-navy/60">
              Keluar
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
