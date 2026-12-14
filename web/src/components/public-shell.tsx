import Image from "next/image";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { SiteNav } from "@/components/site-nav";
import { photos, type PhotoName } from "@/lib/photos";
import { waLink } from "@/lib/wa";

export const OWNER_WA = () => process.env.OWNER_WA || "6281311506025";

/**
 * Frame for every customer-facing page, matching the landing page: brand-blue
 * header with a travel photo fading into it, flat cards overlapping it, footer.
 */
export function PublicShell({
  eyebrow,
  top,
  bottom,
  lead,
  chips,
  headerExtra,
  width = "xl",
  photo = "pyramids",
  sheet,
  tabBar = true,
  children,
}: {
  /** Phone bottom tab bar; member pages turn it off because they have their own. */
  tabBar?: boolean;
  /** Wrap the content in a raised light panel (for pages whose first element is text, not a card). */
  sheet?: boolean;
  eyebrow?: ReactNode;
  top: ReactNode;
  bottom?: ReactNode;
  lead?: ReactNode;
  chips?: string[];
  /** Extra content inside the header, under the lead (e.g. member tabs). */
  headerExtra?: ReactNode;
  /** "md" keeps a single narrow column (sign-in); the rest line up with the header. */
  width?: "md" | "xl";
  /** Header photo; null leaves the header plain blue. */
  photo?: PhotoName | null;
  children: ReactNode;
}) {
  const p = photo ? photos[photo] : null;
  return (
    <div className="public-app min-h-dvh bg-canvas text-base text-ink">
      <div className="p-2 sm:p-3">
        <header className="relative isolate overflow-hidden rounded-[28px] bg-ocean text-white">
          {p && (
            // Same fade as the landing page: below the text on phones, to the right on desktop.
            // Member pages (sheet) keep the phone header short, so no photo there.
            <div
              className={`absolute inset-x-0 bottom-0 -z-10 h-44 [mask-image:linear-gradient(to_bottom,transparent,black_60%)] sm:left-auto sm:top-0 sm:h-auto sm:w-[60%] sm:[clip-path:inset(0_0_0_2px)] sm:[mask-composite:intersect] sm:[mask-image:linear-gradient(to_right,transparent_3%,black_60%),linear-gradient(to_bottom,transparent_8%,black_45%)] ${sheet ? "hidden sm:block" : ""}`}
            >
              <Image
                src={p.src}
                alt=""
                fill
                priority
                decoding="sync"
                sizes="(min-width:640px) 60vw, 100vw"
                className="object-cover object-[75%_60%]"
              />
            </div>
          )}
          <SiteNav
            logo={<Logo tone="white" size={28} />}
            waHref={waLink(
              OWNER_WA(),
              "Assalamualaikum Temantiket, saya mau tanya.",
            )}
          />
          <div
            className={`mx-auto max-w-6xl px-4 pt-5 sm:px-6 sm:pb-32 sm:pt-12 ${sheet ? "pb-7" : p ? "pb-40" : "pb-24"}`}
          >
            <h1 className="max-w-2xl text-balance text-[1.75rem] font-bold leading-[1.15] tracking-[-0.022em] sm:text-4xl lg:text-[2.75rem]">
              {top}
              {bottom && (
                <>
                  <br />
                  {bottom}
                </>
              )}
            </h1>
            {/* Facts about this page (an order code) sit under the title as plain text, not as a badge. */}
            {eyebrow && (
              <p className="mt-3 text-base font-medium tabular-nums text-white/90">
                {eyebrow}
              </p>
            )}
            {lead && (
              <p className="mt-4 max-w-md text-base leading-relaxed text-white/90">
                {lead}
              </p>
            )}
            {chips && chips.length > 0 && (
              <ul className="mt-5 flex max-w-lg flex-wrap gap-x-5 gap-y-2">
                {chips.map((c) => (
                  <li
                    key={c}
                    className="flex items-center gap-1.5 text-sm font-medium text-white"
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
        className={`relative z-10 mx-auto ${width === "md" ? "max-w-xl" : "max-w-6xl"} sm:-mt-24 sm:px-6 ${sheet ? "mt-1 px-2" : "-mt-20 px-4"}`}
      >
        {sheet ? (
          <div className="rounded-[28px] bg-canvas p-2 sm:p-6">{children}</div>
        ) : (
          children
        )}
      </main>

      <SiteFooter
        tabBar={tabBar}
        credits={
          p && (
            <>
              Foto: <a href={p.url}>{p.title}</a> oleh {p.by}
            </>
          )
        }
      />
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

/** Flat white card: no shadow, no outline. The page background does the separating. */
export function Panel({
  title,
  sub,
  children,
  className = "",
}: {
  title?: ReactNode;
  sub?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  // Lists pass their own padding (p-0), so the two never fight.
  const pad = /(^|\s)p-\d/.test(className) ? "" : "p-5 sm:p-7";
  return (
    <section className={`rounded-3xl bg-white ${pad} ${className}`}>
      {title && (
        <div className="mb-5">
          <h2 className="text-xl font-bold leading-tight tracking-[-0.022em] sm:text-2xl">
            {title}
          </h2>
          {sub && <p className="mt-1 text-sm text-ink/70">{sub}</p>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Section headline between cards. */
export function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 mt-9 text-xl font-bold tracking-[-0.022em] sm:text-2xl">
      {children}
    </h2>
  );
}

const ICONS = {
  chevron: "m6 9 6 6 6-6",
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
                : "bg-navy text-white"
            }`}
          >
            {i + 1}
          </span>
          <span className="pt-1">
            <span className="block font-semibold leading-snug">{s.title}</span>
            {s.body && (
              <span
                className={`mt-1 block text-sm leading-relaxed ${light ? "text-white/85" : "text-ink/65"}`}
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

/** Blue help card with a WhatsApp button. */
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
    <div className="rounded-3xl bg-ocean p-5 text-white sm:p-7">
      <p className="text-xl font-bold leading-tight tracking-[-0.022em]">
        {title}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-white/90">{body}</p>
      <a
        href={waLink(OWNER_WA(), waText)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-5 inline-flex min-h-12 items-center rounded-full bg-brand-300 px-6 font-semibold text-navy transition-colors hover:bg-brand-200"
      >
        Chat WhatsApp
      </a>
    </div>
  );
}
