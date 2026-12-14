"use client";

import { useEffect } from "react";
import { btn } from "@/components/ui";

// Unexpected failures only. Validation messages are shown in-page via guard().
export default function AdminError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = (error as { digest?: string })?.digest;
  return (
    <div className="max-w-xl py-10">
      <p className="text-2xl font-bold tracking-tight text-ink">
        Ada yang gagal
      </p>
      <p className="mt-2 text-sm text-gray-600">
        Perubahan terakhir mungkin belum tersimpan. Coba lagi. Kalau tetap
        gagal, catat kode di bawah dan kirim ke developer.
      </p>
      {digest && (
        <p className="mt-2 font-mono text-xs text-gray-400">Kode: {digest}</p>
      )}
      <div className="mt-5 flex gap-2">
        <button
          onClick={() => retry()}
          className={btn.primary}
        >
          Coba lagi
        </button>
        <a
          href="/admin"
          className={btn.secondary}
        >
          Ke Beranda
        </a>
      </div>
    </div>
  );
}
