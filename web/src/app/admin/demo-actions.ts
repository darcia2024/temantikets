"use server";

import { revalidatePath } from "next/cache";
import { audit, fail, guard } from "@/lib/action";
import { requireOwner } from "@/lib/auth";
import { clearDemo, demoCount, seedDemo } from "@/lib/demo";

const BACK = "/admin/lainnya";

/** Fill the app with clearly marked sample data, so every screen can be seen filled in. */
export async function fillDemoData() {
  await requireOwner();
  await guard(BACK, async () => {
    if ((await demoCount()) > 0)
      fail("Data contoh sudah ada. Hapus dulu kalau mau isi ulang.");
    const r = await seedDemo();
    await audit("demo", null, "seed", null, r);
    revalidatePath("/", "layout");
    return `${BACK}?ok=${encodeURIComponent(`Data contoh dibuat: ${r.customers} customer, ${r.bookings} tiket, ${r.voas} VOA. Buka Ops Center untuk melihat.`)}#data-contoh`;
  });
}

/** Remove all sample data (customers marked "demo" and everything attached to them). */
export async function clearDemoData() {
  await requireOwner();
  await guard(BACK, async () => {
    const n = await clearDemo();
    await audit("demo", null, "clear", null, { customers: n });
    revalidatePath("/", "layout");
    return `${BACK}?ok=${encodeURIComponent(n ? `Data contoh dihapus (${n} customer beserta ordernya).` : "Tidak ada data contoh.")}#data-contoh`;
  });
}
