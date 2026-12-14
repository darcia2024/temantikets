import { PublicShell } from "@/components/public-shell";
import { CardSkeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <PublicShell top="Pembayaran." bottom="Sedang memuat tagihan…" photo={null}>
      <CardSkeleton rows={5} />
    </PublicShell>
  );
}
