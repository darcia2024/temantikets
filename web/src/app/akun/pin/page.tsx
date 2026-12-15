import Link from "next/link";
import { requireMember } from "@/lib/member";
import { PinSetup } from "../pin";

export const metadata = { title: "Ganti PIN" };

export default async function GantiPin() {
  await requireMember();
  return (
    <div className="mx-auto max-w-sm">
      <h2 className="text-center text-xl font-bold tracking-[-0.022em]">Ganti PIN</h2>
      <p className="mt-1 text-center text-sm text-ink/70">PIN lama tidak berlaku lagi setelah ini.</p>
      <div className="mt-6">
        <PinSetup change />
      </div>
      <Link href="/akun" className="mt-4 block py-2 text-center text-sm font-semibold text-brand-700">
        Batal
      </Link>
    </div>
  );
}