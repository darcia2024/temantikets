import { Bar, ListSkeleton } from "@/components/skeleton";

// Shown at once when an admin link is tapped, while the server loads the data.
export default function Loading() {
  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <Bar className="h-7 w-40" />
        <Bar className="h-9 w-20" />
      </div>
      <ListSkeleton cards={4} />
    </div>
  );
}
