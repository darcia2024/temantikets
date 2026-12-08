"use client";

import { useActionState } from "react";
import { unlockDetail, type UnlockState } from "./actions";

const input =
  "mt-1 block w-full rounded-xl bg-white px-3 py-2.5 text-base ring-1 ring-ink/10 focus:ring-2 focus:ring-brand-500 focus:outline-none";

export function LacakPassengers({
  code,
  names,
}: {
  code: string;
  /** Already shortened on the server. */
  names: string[];
}) {
  const [state, action, pending] = useActionState<UnlockState, FormData>(
    unlockDetail.bind(null, code),
    {},
  );
  return (
    <div className="space-y-3 pt-3">
      {state.detail ?? (
        <>
          <ul className="space-y-1.5">
            {names.map((n, i) => (
              <li
                key={i}
                className="rounded-xl bg-brand-50 px-3 py-2 text-sm font-medium"
              >
                {i + 1}. {n}
              </li>
            ))}
          </ul>
          <form action={action} className="space-y-3">
            <p className="text-sm leading-relaxed text-ink/70">
              Untuk melihat data lengkap dan jadwal penerbangan, isi data salah
              satu penumpang.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Nomor paspor
                <input
                  name="passportNo"
                  required
                  autoComplete="off"
                  autoCapitalize="characters"
                  className={input}
                />
              </label>
              <label className="block text-sm font-medium">
                Tanggal lahir
                <input
                  name="birthDate"
                  type="date"
                  required
                  className={input}
                />
              </label>
            </div>
            {state.error && (
              <p role="alert" className="text-sm font-medium text-red-700">
                {state.error}
              </p>
            )}
            <button
              disabled={pending}
              className="rounded-full bg-brand-300 text-brand-900 px-5 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {pending ? "Mengecek..." : "Lihat detail"}
            </button>
          </form>
        </>
      )}
    </div>
  );
}
