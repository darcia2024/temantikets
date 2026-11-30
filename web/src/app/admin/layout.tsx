import { DesktopBar, MobileBar, SideNav } from "@/components/admin-nav";
import { Logo } from "@/components/logo";
import { requireOwner } from "@/lib/auth";

// Phone: app-style top bar with a slide-in menu (no bottom bar).
// Desktop (lg+): sidebar, ERP-style top bar (breadcrumb, search, quick create) and wide content.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireOwner();
  const today = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
  return (
    <div className="admin-app lg:pl-64">
      <SideNav logo={<Logo tone="white" size={30} />} />
      <MobileBar
        logo={<Logo size={26} />}
        drawerLogo={<Logo tone="white" size={28} />}
      />
      <DesktopBar today={today} />
      <main className="mx-auto max-w-2xl px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-4 lg:max-w-6xl lg:px-8 lg:pb-12 lg:pt-6">
        {/* Detail and form pages (they have a back button) stay at a readable width on desktop. */}
        <div className="lg:[&:has(>header_a[aria-label='Kembali'])]:mx-auto lg:[&:has(>header_a[aria-label='Kembali'])]:max-w-3xl">
          {children}
        </div>
      </main>
    </div>
  );
}
