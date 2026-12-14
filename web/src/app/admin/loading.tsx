import { ListSkeleton } from "@/components/skeleton";

// Shown at once when an admin link is tapped, while the server loads the data.
export default function Loading() {
  return (
    <>
      <div className="page-band mb-5 pb-6 pt-2 lg:mb-8 lg:pb-10 lg:pt-7">
        <div className="my-2 h-7 w-44 animate-pulse rounded-full bg-white/25" />
      </div>
      <ListSkeleton cards={4} />
    </>
  );
}
