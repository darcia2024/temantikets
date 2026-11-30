import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { waLink } from "@/lib/wa";

const OWNER_WA = () => process.env.OWNER_WA || "6281311506025";

const nav = [
  { href: "/", label: "Beranda" },
  { href: "/lacak", label: "Lacak" },
  { href: "/agen", label: "Jadi agen" },
];

/**
 * Frame for every customer-facing page, matching the landing page:
 * gradient header with the title, content cards overlapping it, and a footer.
 */
export function PublicShell({
  eyebrow,
  top,
  bottom,
  lead,
  chips,
  headerExtra,
  width = "lg",
  sheet,
  children,
}: {
  /** Wrap the content in a raised light panel (for pages whose first element is text, not a card). */
  sheet?: boolean;
  eyebrow?: ReactNode;
  top: ReactNode;
  bottom?: ReactNode;
  lead?: ReactNode;
  chips?: string[];
  /** Extra content inside the header, under the lead (e.g. member tabs). */
  headerExtra?: ReactNode;
  width?: "md" | "lg" | "xl";
  children: ReactNode;
}) {
  const max =
    width === "md" ? "max-w-xl" : width === "xl" ? "max-w-6xl" : "max-w-4xl";
  return (
    <div className="min-h-dvh bg-[#f3f6f9] text-[15px] text-ink">
      <div className="p-2 sm:p-3">
        <header className="relative isolate overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#0b2240_0%,#0b3f66_55%,#2a83b4_100%)] text-white">
          <Image
            src="/photos/all-gizah-pyramids.jpg"
            alt=""
            fill
            sizes="100vw"
            className="-z-10 object-cover object-[60%_35%] opacity-[0.12] mix-blend-luminosity"
          />
          <div
            className={`mx-auto flex ${max} items-center justify-between gap-3 px-4 py-5 sm:px-6`}
          >
            <Link
              href="/"
              aria-label="Temantiket, beranda"
              className="shrink-0"
            >
              <Logo tone="white" size={28} />
            </Link>
            <nav aria-label="Menu" className="flex items-center gap-1">
              {nav.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className="hidden rounded-full px-3.5 py-2 text-sm text-white/75 transition hover:bg-white/10 hover:text-white sm:block"
                >
                  {l.label}
                </Link>
              ))}
              <Link
                href="/akun"
                className="rounded-full bg-white/10 px-4 py-2 text-sm font-medium ring-1 ring-white/25 backdrop-blur transition hover:bg-white/20"
              >
                Akun saya
              </Link>
            </nav>
          </div>
          <div
            className={`mx-auto ${max} px-4 pb-8 pt-4 sm:px-6 sm:pb-24 sm:pt-10`}
          >
            {eyebrow && (
              <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs ring-1 ring-white/20 backdrop-blur">
                {eyebrow}
              </p>
            )}
            <h1 className="max-w-2xl text-[1.75rem] font-semibold leading-[1.1] tracking-tight sm:text-[2.6rem]">
              {top}
              {bottom && (
                <>
                  <br />
                  <span className="text-white/60">{bottom}</span>
                </>
              )}
            </h1>
            {lead && (
              <p className="mt-4 max-w-xl leading-relaxed text-white/75">
                {lead}
              </p>
            )}
            {chips && chips.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-2">
                {chips.map((c) => (
                  <li
                    key={c}
                    className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white/85 ring-1 ring-white/15"
                  >
                    <Check />
                    {c}
                  </li>
                ))}
              </ul>
            )}
            {headerExtra}
          </div>
        </header>
      </div>

      <main
        className={`relative z-10 mx-auto mt-3 ${max} px-4 pb-20 sm:-mt-20 sm:px-6`}
      >
        {sheet ? (
          <div className="rounded-[28px] bg-[#f3f6f9] p-4 shadow-2xl shadow-ink/10 ring-1 ring-ink/5 sm:p-6">
            {children}
          </div>
        ) : (
          children
        )}
      </main>

      <footer className={`mx-auto ${max} px-4 pb-10 sm:px-6`}>
        <div className="flex flex-col gap-6 border-t border-ink/[0.07] pt-8 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Logo size={26} />
            <p className="mt-2 text-xs text-ink/45">
              Tiket CGK ⇄ CAI & VOA Mesir Express · sejak 2019
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink/60">
            <Link href="/" className="hover:text-ink">
              Beranda
            </Link>
            <Link href="/lacak" className="hover:text-ink">
              Lacak order
            </Link>
            <Link href="/akun" className="hover:text-ink">
              Akun saya
            </Link>
            <a
              href={waLink(
                OWNER_WA(),
                "Assalamualaikum Temantiket, saya mau tanya.",
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700"
            >
              Chat WhatsApp
            </a>
          </div>
        </div>
        <p className="mt-6 text-xs text-ink/35">
          © {new Date().getFullYear()} Temantiket · mudah, cepat, amanah
        </p>
      </footer>
    </div>
  );
}

export function Check({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      aria-hidden
    >
      <path d="m5 12 4.5 4.5L19 7" strokeLinecap="round" />
    </svg>
  );
}

/** White card with a small icon + title header, used to group form fields. */
export function Panel({
  icon,
  title,
  sub,
  children,
  className = "",
}: {
  icon?: keyof typeof ICONS;
  title?: ReactNode;
  sub?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-3xl bg-white p-5 shadow-xl shadow-ink/[0.04] ring-1 ring-ink/5 sm:p-6 ${className}`}
    >
      {title && (
        <div className="mb-5 flex items-center gap-3">
          {icon && (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <Icon name={icon} />
            </span>
          )}
          <div>
            <h2 className="font-semibold leading-tight">{title}</h2>
            {sub && <p className="text-sm text-ink/50">{sub}</p>}
          </div>
        </div>
      )}
      {children}
    </section>
  );
}

const ICONS = {
  user: "M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  plane:
    "M10.5 21v-2.5L13 17v-4l8 2.5V13l-8-5V3.5a1.5 1.5 0 0 0-3 0V8l-8 5v2.5l8-2.5v4l2.5 1.5V21l-2-.5Z",
  star: "m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z",
  gate: "M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16M4 21h16M9 21v-6h6v6M9 8h6",
  wallet:
    "M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V7Zm0 0V6a2 2 0 0 1 2-2h10M16 13.5h.01",
  search: "m21 21-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z",
  doc: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5M9 13h6m-6 4h4",
  shield: "M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Zm-3 9 2 2 4-4",
  chat: "M21 12a8 8 0 0 1-11.7 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z",
  clock: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  gift: "M20 12v9H4v-9M2 7h20v5H2zM12 21V7m0 0H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7Zm0 0h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7Z",
};

export function Icon({
  name,
  size = 20,
}: {
  name: keyof typeof ICONS;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Numbered vertical steps with a connecting line, like the landing page timeline. */
export function Steps({
  items,
  light,
}: {
  items: { title: string; body?: string }[];
  light?: boolean;
}) {
  return (
    <ol>
      {items.map((s, i) => (
        <li key={s.title} className="relative flex gap-4 pb-5 last:pb-0">
          {i < items.length - 1 && (
            <span
              className={`absolute left-[15px] top-9 h-[calc(100%-28px)] w-px ${light ? "bg-white/20" : "bg-ink/10"}`}
            />
          )}
          <span
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${
              light
                ? "bg-white/15 text-white ring-1 ring-white/25"
                : "bg-ink text-white"
            }`}
          >
            {i + 1}
          </span>
          <span className="pt-1">
            <span className="block font-medium leading-snug">{s.title}</span>
            {s.body && (
              <span
                className={`mt-1 block text-sm leading-relaxed ${light ? "text-white/65" : "text-ink/55"}`}
              >
                {s.body}
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Dark gradient help card with a WhatsApp button. */
export function HelpCard({
  title,
  body,
  waText,
}: {
  title: string;
  body: string;
  waText: string;
}) {
  return (
    <div className="rounded-3xl bg-[linear-gradient(140deg,#0b2240_0%,#0b3f66_60%,#2a83b4_100%)] p-6 text-white">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 ring-1 ring-white/20">
        <Icon name="chat" />
      </span>
      <p className="mt-4 font-semibold">{title}</p>
      <p className="mt-1 text-sm leading-relaxed text-white/65">{body}</p>
      <a
        href={waLink(OWNER_WA(), waText)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-medium text-ink transition hover:bg-brand-50"
      >
        Chat WhatsApp
      </a>
    </div>
  );
}
