import { PublicShell } from "@/components/public-shell";
import { CardSkeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <PublicShell top="Lacak order." bottom="Sedang memuat status…" width="lg">
      <CardSkeleton rows={5} />
    </PublicShell>
  );
}
