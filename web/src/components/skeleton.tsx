/** Grey placeholder blocks shown instantly while a page loads. */
export function Bar({ className = "" }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded-full bg-ink/[0.07] ${className}`} />
  );
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-ink/5">
      <Bar className="h-4 w-1/3" />
      <div className="mt-4 space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <Bar key={i} className={`h-3 ${i % 2 ? "w-2/3" : "w-5/6"}`} />
        ))}
      </div>
    </div>
  );
}

export function ListSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Memuat">
      {Array.from({ length: cards }, (_, i) => (
        <CardSkeleton key={i} rows={i === 0 ? 3 : 2} />
      ))}
    </div>
  );
}
