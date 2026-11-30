"use client";

export function PrintButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={`rounded-full bg-white px-4 py-2 text-sm font-medium ring-1 ring-ink/15 hover:bg-ink/[0.03] print:hidden ${className}`}
    >
      Simpan / cetak
    </button>
  );
}
