import { DesktopBar, MobileBar } from "@/components/admin-nav";
import { Logo } from "@/components/logo";
import { requireOwner } from "@/lib/auth";

// Same look as the landing page: blue header, white page, rules instead of boxes.
// Phone: top bar, bottom tab bar with a centre "new" button, drawer menu.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireOwner();
  return (
    <div className="admin-app min-h-dvh bg-white">
      <MobileBar
        logo={<Logo tone="white" size={28} />}
        drawerLogo={<Logo size={28} />}
      />
      <DesktopBar logo={<Logo tone="white" size={30} />} />
      <main className="mx-auto max-w-6xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:pb-20">
        {/* Detail and form pages (they have a back button) keep a readable line length on desktop. */}
        <div className="lg:[&:has(>header_a[aria-label='Kembali'])>:not(header,nav)]:max-w-3xl">
          {children}
        </div>
      </main>
    </div>
  );
}
