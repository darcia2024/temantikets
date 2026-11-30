import { ListSkeleton } from "@/components/skeleton";

// Member area: the header and tabs stay, only the content shows placeholders.
export default function Loading() {
  return <ListSkeleton cards={3} />;
}
