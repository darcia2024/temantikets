import { BottomNav, SideNav } from "@/components/bottom-nav";
import { Logo } from "@/components/logo";
import { requireOwner } from "@/lib/auth";

// Phone: one column with the bottom menu. Desktop (lg+): sidebar on the left and a wider content area.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireOwner();
  return (
    <div className="lg:pl-64">
      <SideNav logo={<Logo tone="white" size={30} />} />
      <main className="mx-auto max-w-2xl px-4 pb-28 pt-5 lg:max-w-6xl lg:px-8 lg:pb-12 lg:pt-6">
        {/* Detail and form pages (they have a back button) stay at a readable width on desktop. */}
        <div className="lg:[&:has(>header_a[aria-label='Kembali'])]:mx-auto lg:[&:has(>header_a[aria-label='Kembali'])]:max-w-3xl">
          {children}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
