"use client";

import { useActionState } from "react";
import { unlockDetail, type UnlockState } from "./actions";

const input =
  "mt-1.5 block h-12 w-full rounded-xl bg-white px-4 text-base ring-1 ring-inset ring-ink/50 focus:ring-2 focus:ring-navy focus:outline-none";

/** Full passenger and flight data, after matching one passenger's passport and birth date. */
export function LacakPassengers({
  code,
  flights = true,
}: {
  code: string;
  /** False for orders without a flight (Visa Entry Student). */
  flights?: boolean;
}) {
  const [state, action, pending] = useActionState<UnlockState, FormData>(
    unlockDetail.bind(null, code),
    {},
  );
  if (state.detail) return <div className="pt-5">{state.detail}</div>;
  return (
    <form action={action} className="space-y-4 pt-5">
      <p className="max-w-xl leading-relaxed text-ink/75">
        {flights
          ? "Untuk melihat data lengkap dan jadwal penerbangan, isi data salah satu penumpang."
          : "Untuk melihat data lengkap pemohon, isi nomor paspor dan tanggal lahirnya."}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Nomor paspor
          <input
            name="passportNo"
            required
            autoComplete="off"
            autoCapitalize="characters"
            className={input}
          />
        </label>
        <label className="block text-sm font-semibold">
          Tanggal lahir
          <input name="birthDate" type="date" required className={input} />
        </label>
      </div>
      {state.error && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="min-h-12 w-full rounded-full bg-brand-300 px-6 py-3 text-base font-semibold text-navy transition-colors hover:bg-brand-200 disabled:opacity-50 sm:w-auto"
      >
        {pending ? "Mengecek..." : "Lihat detail"}
      </button>
    </form>
  );
}
