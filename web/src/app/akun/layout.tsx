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
        width="md"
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
      bottom="Semua ordermu di satu tempat."
      width="lg"
      sheet
      headerExtra={
        <div className="flex flex-wrap items-end justify-between gap-3">
          <AkunTabs tabs={allTabs} />
          <form action={logout}>
            <button className="rounded-full px-3 py-2 text-xs font-medium text-white/85 hover:text-white">
              Keluar
            </button>
          </form>
        </div>
      }
    >
      {children}
      <div className="h-24 sm:hidden" aria-hidden />
      <AkunBottomBar tabs={allTabs} />
    </PublicShell>
  );
}
