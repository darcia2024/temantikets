import { DesktopBar, MobileBar } from "@/components/admin-nav";
import { Logo } from "@/components/logo";
import { requireOwner } from "@/lib/auth";

// ERP shell in the landing page's colours: white page, rules instead of boxes, blue module headers.
// Desktop: module sidebar and top bar.
// Phone: top bar, bottom tab bar with a centre "new" button, drawer menu.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireOwner();
  return (
    <div className="admin-app min-h-dvh bg-white">
      <MobileBar
        logo={<Logo tone="white" size={28} />}
        drawerLogo={<Logo size={28} />}
      />
      <div className="lg:pl-60">
        <DesktopBar logo={<Logo tone="white" size={30} />} />
        <main className="mx-auto max-w-[96rem] px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:pb-16">
          {/* Detail and form pages (they have a back button) keep a readable line length on desktop. */}
          <div className="lg:[&:has(>header_a[aria-label='Kembali'])>:not(header,nav,.wide)]:max-w-4xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
