"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { savePin, signInPin, type PinState } from "./pin-actions";

const LENGTH = 6;
const START: PinState = { error: null, at: 0 };
const CODE_KEY = "tt_member_code";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"] as const;

/** Six dots and a phone-style number pad. Digits and Backspace on a keyboard work too. */
function PinPad({
  value,
  onChange,
  busy,
  shakeKey,
  label,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  busy: boolean;
  /** Changes when the PIN was wrong, to shake the dots. */
  shakeKey: number;
  label: string;
  error: string | null;
}) {
  const dots = useRef<HTMLDivElement>(null);
  const press = (k: string) => {
    if (busy) return;
    if (k === "del") onChange(value.slice(0, -1));
    else if (value.length < LENGTH) onChange(value + k);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("del");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!shakeKey || !dots.current) return;
    if (!matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    dots.current.animate(
      [0, -10, 9, -7, 5, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 420, easing: "ease-out" },
    );
  }, [shakeKey]);

  return (
    <div>
      <p className="text-center text-sm font-semibold text-ink/75">
        {label}
      </p>
      <div
        ref={dots}
        role="img"
        aria-label={`${label}: ${value.length} dari ${LENGTH} angka terisi`}
        className={`mt-3 flex justify-center gap-3.5 ${busy ? "animate-pulse" : ""}`}
      >
        {Array.from({ length: LENGTH }, (_, i) => (
          <span
            key={i}
            className={`h-3.5 w-3.5 rounded-full transition-[background-color,scale] duration-200 ease-[cubic-bezier(0.3,1.6,0.5,1)] ${
              i < value.length ? "scale-110 bg-navy" : "scale-100 bg-ink/15"
            }`}
          />
        ))}
      </div>
      {/* Right under the dots, where the eye already is. */}
      <p role="alert" className="mt-3 min-h-5 text-balance text-center text-sm font-semibold text-red-700">
        {error}
      </p>
      <div className="mx-auto mt-3 grid max-w-[17rem] grid-cols-3 gap-x-5 gap-y-2">
        {KEYS.map((k, i) =>
          k === "" ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => press(k)}
              disabled={busy}
              aria-label={k === "del" ? "Hapus satu angka" : k}
              className="grid h-16 w-full touch-manipulation select-none place-items-center rounded-full text-2xl font-semibold text-navy transition-[background-color,scale] duration-150 hover:bg-brand-100 active:scale-90 active:bg-brand-200 disabled:opacity-50"
            >
              {k === "del" ? (
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1ZM17 9l-6 6M11 9l6 6" />
                </svg>
              ) : (
                k
              )}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

/** Sign-in: member number (or WA) once, then the PIN. */
export function PinLogin() {
  const [state, action, pending] = useActionState(signInPin, START);
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  // The number used last time on this phone.
  useEffect(() => {
    const saved = localStorage.getItem(CODE_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this phone's storage
    if (saved) setCode(saved);
  }, []);

  // A wrong PIN clears the dots for the next try.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset after the server answered
    if (state.at) setPin("");
  }, [state.at]);

  const change = (v: string) => {
    setPin(v);
    setHint(null);
    if (v.length < LENGTH) return;
    if (!code.trim()) {
      setHint("Isi nomor WA kamu dulu.");
      setPin("");
      codeRef.current?.focus();
      return;
    }
    localStorage.setItem(CODE_KEY, code.trim());
    const fd = new FormData();
    fd.set("code", code);
    fd.set("pin", v);
    startTransition(() => action(fd));
  };

  return (
    // The PIN pad sends the form by itself; Enter in the number field moves on to the PIN.
    <form onSubmit={(e) => e.preventDefault()}>
      <label htmlFor="member-code" className="block text-sm font-semibold">
        Nomor WhatsApp
      </label>
      <input
        ref={codeRef}
        id="member-code"
        name="code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="0812 3456 7890"
        className="field mt-1.5 block w-full bg-white px-4 text-lg font-semibold tracking-wide ring-1"
      />
      <p className="mt-1.5 text-xs text-ink/65">Nomor yang kamu pakai saat pesan. No. member dari kartu juga bisa.</p>
      <div className="mt-6">
        <PinPad value={pin} onChange={change} busy={pending} shakeKey={state.at} label="PIN 6 angka" error={hint ?? state.error} />
      </div>
    </form>
  );
}

/** First PIN after a WhatsApp link, or a new one: typed twice. */
export function PinSetup({ change = false }: { change?: boolean }) {
  const [state, action, pending] = useActionState(savePin, START);
  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPin] = useState("");

  // Any problem starts over from the first PIN.
  useEffect(() => {
    if (!state.at) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset after the server answered
    setFirst(null);
    setPin("");
  }, [state.at]);

  const onChange = (v: string) => {
    setPin(v);
    if (v.length < LENGTH) return;
    if (first === null) {
      // Let the last dot fill before the pad clears for the second round.
      setTimeout(() => {
        setFirst(v);
        setPin("");
      }, 180);
    } else {
      const fd = new FormData();
      fd.set("pin", first);
      fd.set("pin2", v);
      startTransition(() => action(fd));
    }
  };

  return (
    <div>
      <ol className="mb-6 flex justify-center gap-2" aria-label="Langkah">
        {[0, 1].map((i) => (
          <li
            key={i}
            aria-current={(first === null ? 0 : 1) === i ? "step" : undefined}
            className={`h-1.5 rounded-full transition-all duration-300 ${(first === null ? 0 : 1) === i ? "w-8 bg-navy" : "w-3 bg-ink/15"}`}
          />
        ))}
      </ol>
      <PinPad
        key={first === null ? "a" : "b"}
        value={pin}
        onChange={onChange}
        busy={pending}
        shakeKey={state.at}
        label={first === null ? (change ? "PIN baru, 6 angka" : "Buat PIN 6 angka") : "Ketik sekali lagi"}
        error={first === null ? state.error : null}
      />
    </div>
  );
}
