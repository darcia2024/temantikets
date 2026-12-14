import { DesktopBar, MobileBar } from "@/components/admin-nav";
import { Logo } from "@/components/logo";
import { requireOwner } from "@/lib/auth";

// Desktop: menu, top bar and page header share the landing page's blue, the work sits on white.
// Phone: top bar, bottom tab bar with a centre "new" button, drawer menu.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireOwner();
  return (
    <div className="admin-app erp min-h-dvh bg-white">
      <a
        href="#isi"
        className="fixed left-4 top-3 z-50 -translate-y-20 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-navy shadow-lg focus:translate-y-0"
      >
        Langsung ke isi
      </a>
      <MobileBar
        logo={<Logo tone="white" size={28} />}
        drawerLogo={<Logo size={28} />}
      />
      <div className="lg:pl-60">
        <DesktopBar logo={<Logo tone="white" size={30} />} />
        <main id="isi" tabIndex={-1} className="px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] outline-none sm:px-6 lg:pb-16">
          {/* Detail and form pages (they have a back button) keep a readable line length on desktop. */}
          <div className="lg:[&:has(>header_a[aria-label='Kembali'])>:not(header,nav,.wide)]:max-w-4xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
