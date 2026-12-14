import { PublicShell } from "@/components/public-shell";
import { getMember } from "@/lib/member";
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
  const allTabs = [
    ...tabs,
    ...(member.agentStatus ? [{ href: "/akun/agen", label: "Agen" }] : []),
    ...(member.agentStatus === "aktif"
      ? [{ href: "/akun/agen/order", label: "Tracking" }]
      : []),
  ];
  return (
    <PublicShell
      top={`Halo, ${member.name.split(/\s+/)[0]}.`}
      bottom="Semua ordermu di sini."
      photo="felucca"
      sheet
      tabBar={false}
      headerExtra={
        <div className="mt-5 flex flex-wrap items-center gap-2 sm:mt-7">
          <AkunTabs tabs={allTabs} />
          <form action={logout}>
            <button className="min-h-11 rounded-full bg-navy/35 px-5 text-sm font-semibold text-white transition-colors hover:bg-navy/60">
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
