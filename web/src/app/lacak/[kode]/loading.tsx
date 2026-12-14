import { CardSkeleton } from "@/components/skeleton";
import { LacakFrame } from "./frame";

export default function Loading() {
  return (
    <LacakFrame kicker="Lacak order" title="Memuat status…">
      <CardSkeleton rows={5} />
    </LacakFrame>
  );
}
