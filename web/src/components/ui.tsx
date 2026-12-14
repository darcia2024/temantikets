import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import type { Tone } from "@/lib/status";

// Ops-console status chips in the three brand colours only (light blue, dark blue, white).
// Urgency is told by weight: solid dark blue > solid light blue > light tint > outline > plain.
const toneClass: Record<Tone, string> = {
  red: "bg-ink text-white ring-ink before:bg-sky-brand", // urgent / cancelled
  amber: "bg-brand-500 text-white ring-brand-500 before:bg-white", // needs attention
  blue: "bg-brand-50 text-brand-800 ring-brand-200 before:bg-brand-500", // in progress
  violet: "bg-brand-100 text-ink ring-brand-200 before:bg-ink", // changing / with Mandub
  green: "bg-white text-ink ring-ink/70 before:bg-ink", // done
  gray: "bg-white text-ink/65 ring-ink/15 before:bg-ink/30", // neutral
};

export function Badge({
  tone = "gray",
  children,
}: {
  tone?: Tone;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 before:h-1.5 before:w-1.5 before:rounded-full ${toneClass[tone]}`}
    >
      {children}
    </span>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  // Default padding only when the caller sets none (lists pass p-0), so the two never fight.
  const pad = /(^|\s)p-\d/.test(className) ? "" : "p-5";
  const bg = /(^|\s)bg-/.test(className) ? "" : "bg-white";
  const ring = /(^|\s)ring-/.test(className) ? "" : "ring-ink/5";
  return (
    <section className={`rounded-3xl ring-1 ${bg} ${ring} ${pad} ${className}`}>
      {children}
    </section>
  );
}

/**
 * Blank lines separate entries. The first line introduces a multi-line entry.
 */
export function NoteBlock({ text }: { text: string }) {
  const groups = text
    .split(/\n\s*\n/)
    .map((g) =>
      g
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    )
    .filter((g) => g.length > 0);
  if (groups.length === 0) return null;
  return (
    <section className="mt-5 border-t border-ink/10 pt-4" aria-label="Catatan order">
      <h3 className="mb-2 text-sm font-semibold text-ink">Catatan order</h3>
      <ul className="divide-y divide-ink/10 rounded-xl border border-ink/10 px-3.5 sm:px-4">
        {groups.map((lines, i) => (
          <li key={i} className="space-y-1.5 py-3 text-sm leading-relaxed wrap-anywhere">
            <p className={lines.length > 1 ? "font-semibold text-ink" : "text-ink/75"}>
              {lines[0]}
            </p>
            {lines.slice(1).map((line, j) => (
              <p key={j} className="text-ink/75">{line}</p>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PageHeader({
  title,
  back,
  action,
}: {
  title: string;
  back?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-4 flex items-center gap-3">
      {back && (
        <Link
          href={back}
          className="-ml-1 rounded-full p-2 text-gray-500 hover:bg-gray-100"
          aria-label="Kembali"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden
          >
            <path
              d="M12.5 4.5 7 10l5.5 5.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
      )}
      <h1 className="flex-1 text-[26px] font-semibold leading-tight tracking-tight text-ink">
        {title}
      </h1>
      {action}
    </header>
  );
}

// Pill buttons, same as the landing page.
const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition active:scale-[0.98] disabled:opacity-50";
export const btn = {
  primary: `${btnBase} btn-primary`,
  secondary: `${btnBase} btn-secondary bg-white text-ink ring-1 ring-ink/15 hover:bg-ink/[0.03]`,
  danger: `${btnBase} bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50`,
  wa: `${btnBase} btn-wa bg-brand-600 text-white hover:bg-brand-700`,
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof btn }) {
  return <button {...props} className={`${btn[variant]} ${className}`} />;
}

export function WaButton({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={btn.wa}>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden
      >
        <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.2.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.2Z" />
      </svg>
      {children}
    </a>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink/80">
        {label}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-gray-500">{hint}</span>}
    </label>
  );
}

const inputClass =
  "field block w-full rounded-xl border-0 bg-white px-4 py-3 text-ink ring-1 ring-ink/10 placeholder:text-ink/50 focus:ring-2 focus:ring-brand-500 focus:outline-none";

export function Input(props: ComponentProps<"input">) {
  return (
    <input {...props} className={`${inputClass} ${props.className ?? ""}`} />
  );
}

export function Select(props: ComponentProps<"select">) {
  return (
    <select {...props} className={`${inputClass} ${props.className ?? ""}`} />
  );
}

export function Textarea(props: ComponentProps<"textarea">) {
  return (
    <textarea
      rows={3}
      {...props}
      className={`${inputClass} ${props.className ?? ""}`}
    />
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="empty-note rounded-3xl border border-dashed border-ink/15 p-4 text-center sm:p-6 text-sm text-ink/65">
      {children}
    </p>
  );
}

export function Row({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className="text-gray-500">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 mt-8 text-base font-semibold tracking-tight text-ink">
      {children}
    </h2>
  );
}
