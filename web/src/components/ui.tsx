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
  // A plain block with a rule above it, like the landing page. Only a caller that asks for
  // a background gets a filled panel, so the one thing that matters stands out.
  const filled = /(^|\s)bg-/.test(className);
  const pad = /(^|\s)p-\d/.test(className);
  const base = filled
    ? `rounded-xl ${pad ? "" : "p-4 sm:p-5"}`
    : `flat-block border-t border-ink/15 ${pad ? "[&>*]:px-0" : "py-4"}`;
  return (
    <section className={`${base} ${className}`}>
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
      <ul className="divide-y divide-ink/10">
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

export type HeaderStat = {
  label: string;
  value: string;
  note?: string;
  href?: string;
};

/** The blue header: the page's name, one line on what matters now, and its key figures. */
export function PageHeader({
  title,
  back,
  note,
  stats = [],
  action,
  children,
}: {
  title: string;
  back?: string;
  note?: ReactNode;
  stats?: HeaderStat[];
  /** Desktop only; phones have the centre "+" button. */
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="page-band mb-5 pb-5 pt-1 text-white lg:mb-8 lg:pb-6 lg:pt-2">
      <div className="flex items-start gap-3">
      {back && (
        <Link
          href={back}
          className="-ml-2.5 grid h-11 w-11 shrink-0 place-items-center rounded-full text-white hover:bg-white/15"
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
        <div className={`min-w-0 flex-1 ${back ? "pt-1.5 lg:pt-0" : ""}`}>
          <h1 className="text-2xl font-bold leading-[1.15] wrap-break-word lg:text-[2rem]">
            {title}
          </h1>
          {note && <div className="mt-1.5 text-white/90">{note}</div>}
        </div>
        {action && <div className="hidden shrink-0 sm:block">{action}</div>}
      </div>
      {stats.length > 0 && (
        <ul className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 lg:gap-y-4 max-lg:[&>:last-child:nth-child(odd)]:col-span-2 lg:mt-7 lg:grid-cols-[repeat(auto-fit,minmax(11.5rem,1fr))] lg:gap-x-8">
          {stats.map((k) => {
            const body = (
              <>
                <span className="block text-sm text-white/90">{k.label}</span>
                <span className="mt-0.5 block text-xl font-bold tabular-nums lg:text-2xl lg:leading-tight xl:text-[1.75rem]">
                  {k.value}
                </span>
                {k.note && <span className="block text-xs text-white/85">{k.note}</span>}
              </>
            );
            return (
              <li key={k.label} className="border-t border-white/25 pt-2 lg:pt-3">
                {k.href ? (
                  <Link href={k.href} className="block hover:underline hover:underline-offset-4">
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      )}
      {children}
    </header>
  );
}

// Pill buttons, same as the landing page.
const btnBase =
  "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition active:scale-[0.98] disabled:opacity-50";
export const btn = {
  primary: `${btnBase} btn-primary`,
  secondary: `${btnBase} btn-secondary bg-white text-ink ring-1 ring-ink/15 hover:bg-ink/[0.03]`,
  danger: `${btnBase} btn-danger bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50`,
  wa: `${btnBase} btn-wa bg-brand-600 text-white hover:bg-brand-700`,
};

/** Underlined tabs, same as the search box on the landing page. */
export function Tabs({
  items,
  label,
  className = "",
}: {
  items: { href: string; label: ReactNode; active: boolean }[];
  label: string;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={`tab-bar flex gap-6 overflow-x-auto border-b border-ink/15 [scrollbar-width:none] lg:gap-8 ${className}`}
    >
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={`flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-[3px] text-sm font-semibold transition-colors ${
            t.active
              ? "border-brand-500 text-ink"
              : "border-transparent text-ink/65 hover:text-ink"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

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
    <h2 className="mb-2 mt-8 text-lg font-bold leading-tight text-ink lg:mb-3 lg:mt-12 lg:text-xl">
      {children}
    </h2>
  );
}
