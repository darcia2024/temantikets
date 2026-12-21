import { bankLogo } from "@/lib/bank-logo";
import { IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { canOpenInvoice } from "@/lib/invoice-access";
import { invoiceDoc, type InvoiceDoc } from "@/lib/invoice-doc";
import { FACT_ICON, TRIP_ICONS, type TripIcon } from "@/lib/invoice-icons";
import { orderLinkMetadata } from "@/lib/og-links";
import { findPayOrder } from "@/lib/pay-link";
import { getSettings } from "@/lib/settings";
import { unlockInvoice } from "./actions";

export const metadata = orderLinkMetadata("invoice", "Invoice");

/** The invoice reads as a document, so it has its own face, apart from the Inter of the site. */
const plex = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });

/** Small caps heading of a part of the invoice. */
const label = "text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-800";
/** Amounts line up digit under digit. */
const num = "tabular-nums";
/** A part of the sheet: a heading over a thin rule, no box around it. */
function Box({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 ${className}`}>
      <h2 className={`${label} border-b border-ink/25 pb-1.5`}>{title}</h2>
      <div className="pt-2.5">{children}</div>
    </section>
  );
}

function Locked({ token, wrong, numeric }: { token: string; wrong?: string; numeric: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col justify-center bg-ocean px-4 py-10 text-ink">
      <main className="mx-auto w-full max-w-md rounded-2xl bg-white p-6 sm:p-10">
        <Logo size={34} />
        <h1 className="mt-8 text-4xl font-bold tracking-tight sm:text-5xl">Invoice</h1>
        <p className="mt-3 text-ink/75">Masukkan password yang kami kirim bersama link ini di WhatsApp.</p>
        <form action={unlockInvoice.bind(null, token)} className="mt-6">
          <label htmlFor="password" className="text-sm font-semibold">
            Password
          </label>
          <input
            id="password"
            name="password"
            required
            autoFocus
            autoComplete="off"
            autoCapitalize="none"
            inputMode={numeric ? "numeric" : undefined}
            aria-invalid={!!wrong}
            aria-describedby={wrong ? "password-error" : undefined}
            className="mt-1.5 block h-14 w-full rounded-xl border border-ink/25 bg-white px-4 font-mono text-xl tracking-widest focus:border-brand-700 focus:outline-2 focus:outline-brand-700"
          />
          {wrong && (
            <p id="password-error" role="alert" className="mt-2 text-sm font-semibold text-brand-700">
              {wrong === "tunggu"
                ? "Terlalu banyak percobaan. Coba lagi 10 menit lagi."
                : "Password salah. Cek lagi pesan WhatsApp dari kami."}
            </p>
          )}
          <button
            type="submit"
            className="mt-4 h-14 w-full rounded-full bg-ocean px-6 font-semibold text-white hover:bg-brand-800"
          >
            Buka invoice
          </button>
        </form>
      </main>
    </div>
  );
}

/** The state of the invoice, stamped beside the title on the blue band. Taken from what the invoice already says. */
function Stamp({ doc }: { doc: InvoiceDoc }) {
  const status = doc.meta.find((m) => m.label === "Status")?.value ?? "Menunggu pembayaran";
  const paid = status === "Lunas";
  return (
    <span
      className={`inline-block rounded-md border-2 px-2.5 py-0.5 text-xs font-bold uppercase tracking-[0.12em] [print-color-adjust:exact] ${
        paid ? "border-white bg-white text-brand-800" : "border-white/80 text-white"
      }`}
    >
      {status}
    </span>
  );
}

/**
 * Temantiket's company stamp in blue ink, see-through so the signature under it still reads.
 * The same file is printed on the PDF; scripts/make-stamp.mts draws it.
 */
function CompanyStamp({ className = "" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small static drawing, the same one the PDF prints
    <img
      src="/brand/stamp.svg"
      alt="Cap Temantiket"
      width={140}
      height={140}
      className={`pointer-events-none opacity-90 mix-blend-multiply [print-color-adjust:exact] ${className}`}
    />
  );
}
function Lines({ lines }: { lines: string[] }) {
  return (
    <div className="break-words leading-snug">
      {lines.map((l, i) => (
        <p key={i} className={i ? "text-ink/70" : "font-semibold"}>
          {l}
        </p>
      ))}
    </div>
  );
}

/** Thin blue line icons for the trip, drawn to sit with the outlined look of the sheet. */
function Icon({ name, className = "size-[18px]" }: { name: TripIcon; className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 text-brand-600 ${className}`}
    >
      <path d={TRIP_ICONS[name]} />
    </svg>
  );
}
function Trip({ trip }: { trip: NonNullable<InvoiceDoc["trip"]> }) {
  return (
    <Box title="Rencana perjalanan" className="mt-5">
      {trip.flights.length > 0 && (
        <ol className="-my-1 divide-y divide-ink/15">
          {trip.flights.map((f, i) => (
            <li key={i} className="py-3">
              <div className="grid gap-x-5 gap-y-2 sm:grid-cols-[8.5rem_minmax(0,1fr)_minmax(0,1fr)_7.5rem]">
                <div className="flex items-center gap-2.5 sm:items-start">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-brand-600/50">
                    <Icon name="plane" className="size-4" />
                  </span>
                  <p className="text-sm font-semibold leading-tight sm:mt-1.5 sm:text-[15px]">
                    {f.date}
                    <span className="font-normal text-ink/60 sm:hidden"> · {[f.flight, f.duration].filter(Boolean).join(" · ")}</span>
                  </p>
                </div>
                {[f.from, f.to].map((p, n) => (
                  <div key={n} className="flex gap-2.5 pl-[42px] sm:pl-0">
                    <Icon name={n ? "landing" : "takeoff"} className="mt-0.5 size-[18px]" />
                    <div className="min-w-0">
                      <p>
                        <span className={`${num} font-semibold`}>{p.time}</span>{" "}
                        <span className="font-semibold">{p.code}</span> {p.city}
                      </p>
                      <p className="text-[13px] leading-snug text-ink/60">
                        {[p.airport, n === 1 && f.to.date].filter(Boolean).join(", ")}
                      </p>
                    </div>
                  </div>
                ))}
                <div className="hidden text-right text-sm sm:block">
                  <p className="font-semibold">{f.flight}</p>
                  {f.duration && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-ink/60">
                      <Icon name="clock" className="size-3.5" />
                      {f.duration}
                    </p>
                  )}
                </div>
              </div>
              {f.transit && (
                <p className="mt-2.5 ml-[42px] flex w-fit items-center gap-2 rounded-full border border-dashed border-brand-600/50 px-3 py-1 text-sm text-ink/75 sm:ml-[8.5rem]">
                  <Icon name="clock" className="size-4" />
                  {f.transit}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
      {trip.facts.length > 0 && (
        <dl className={`grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3 ${trip.flights.length ? "mt-2 border-t border-ink/15 pt-3" : ""}`}>
          {trip.facts.map((f) => (
            <div key={f.label} className="flex min-w-0 gap-2.5">
              <Icon name={FACT_ICON[f.label] ?? "plane"} className="mt-0.5 size-[18px]" />
              <div className="min-w-0">
                <dt className="text-ink/60">{f.label}</dt>
                <dd className="break-words font-medium">{f.value}</dd>
              </div>
            </div>
          ))}
        </dl>
      )}
    </Box>
  );
}

function Guide({ guide }: { guide: InvoiceDoc["guides"][number] }) {
  return (
    <Box title={guide.title} className="mt-5">
      <ol className="grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
        {guide.items.map((it, i) => (
          <li key={it.title} className="grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2">
            <span className="flex size-6 items-center justify-center rounded-full border-[1.5px] border-brand-700 text-xs font-bold text-brand-700">
              {i + 1}
            </span>
            <div className="min-w-0 text-sm leading-snug">
              <p className="font-semibold">{it.title}</p>
              {it.when && <p className="font-medium text-brand-700">{it.when}</p>}
              <p className="mt-0.5 text-pretty text-ink/70">{it.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </Box>
  );
}

const button =
  "inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full px-4 text-center text-[15px] font-semibold md:px-5";
const outline = "bg-white text-brand-700 ring-1 ring-inset ring-brand-700/40 hover:bg-brand-50";

function Actions({ doc, token, className }: { doc: InvoiceDoc; token: string; className: string }) {
  return (
    <div className={`print:hidden ${className}`}>
      {/* On a phone this one sits under the amount, so the bar keeps two buttons. */}
      {doc.trackHref && (
        <Link href={`/lacak/${encodeURIComponent(doc.code)}`} className={`${button} ${outline} max-md:hidden`}>
          Lacak proses
        </Link>
      )}
      {doc.open && (
        <Link href={`/bayar/${token}`} className={`${button} ${outline}`}>
          Kirim bukti
        </Link>
      )}
      {/* A plain link: the browser downloads the file the route sends. */}
      <a href={`/invoice/${token}/pdf`} download className={`${button} bg-ocean text-white hover:bg-brand-800`}>
        Download PDF
      </a>
    </div>
  );
}

function DueBlock({ doc }: { doc: InvoiceDoc }) {
  return (
    <section className="rounded-xl border-2 border-brand-700 px-4 py-3 md:px-5 md:py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="text-sm font-semibold uppercase tracking-[0.1em] text-brand-800">{doc.due.label}</h2>
        {doc.due.value && (
          <div className="ml-auto flex items-center gap-3 md:gap-5">
            {doc.paid && (
              // The green LUNAS stamp sits beside the amount, never over it. The PDF prints the same one.
              // eslint-disable-next-line @next/next/no-img-element -- a small static drawing
              <img
                src="/brand/lunas.svg"
                alt="Lunas"
                width={200}
                height={92}
                className="pointer-events-none -my-2 w-[96px] -rotate-[8deg] opacity-90 mix-blend-multiply [print-color-adjust:exact] md:w-[128px]"
              />
            )}
            <p className={`${num} text-[28px] font-bold leading-tight tracking-tight text-brand-800 md:text-[32px]`}>{doc.due.value}</p>
          </div>
        )}
      </div>
      {(doc.due.rupiah || doc.due.words || doc.due.note) && (
        <div className="mt-1.5 space-y-0.5 border-t border-ink/15 pt-2 text-sm text-ink/75">
          {doc.due.rupiah && <p className="font-semibold text-ink">{doc.due.rupiah}</p>}
          {doc.due.words && <p className="italic first-letter:uppercase">{doc.due.words}</p>}
          {doc.due.note && <p className="text-pretty">{doc.due.note}</p>}
        </div>
      )}
    </section>
  );
}

function PayHow({ doc }: { doc: InvoiceDoc }) {
  return (
    <Box title="Cara bayar">
      <div className="space-y-2 text-sm leading-snug">
        {doc.bank.map((b) => {
          const logo = bankLogo(b);
          return (
            <div key={b} className="flex items-center gap-3">
              {logo && (
                // eslint-disable-next-line @next/next/no-img-element -- small static logo, also printed
                <img src={logo.web} alt={`Bank ${logo.name}`} width={96} height={28} className="h-5 w-auto" />
              )}
              <p className={`${num} break-words text-[15px] font-semibold`}>{b}</p>
            </div>
          );
        })}
        {doc.holder && (
          <p>
            a.n. <span className="font-semibold">{doc.holder}</span>
          </p>
        )}
        {doc.payNotes.map((n) => (
          <p key={n} className="text-ink/70">
            {n}
          </p>
        ))}
      </div>
    </Box>
  );
}

function Payments({ doc }: { doc: InvoiceDoc }) {
  return (
    <Box title="Pembayaran masuk">
      <ul className="-my-1 divide-y divide-ink/15 text-sm">
        {doc.payments.map((p, i) => (
          <li key={i} className="flex justify-between gap-4 py-1.5">
            <span>{p.label}</span>
            <span className={`${num} shrink-0 font-semibold`}>{p.value}</span>
          </li>
        ))}
      </ul>
    </Box>
  );
}

function Items({ doc }: { doc: InvoiceDoc }) {
  const included = (amount: string) => (
    <span className="text-xs font-semibold uppercase tracking-wider text-ink/55">{amount}</span>
  );
  return (
    <section className="mt-5">
      <table className="w-full border-collapse text-[15px]">
        <thead className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-800">
          <tr className="border-y-2 border-ink [&>th]:px-3 [&>th]:py-2">
            <th scope="col" className="text-left">Rincian</th>
            <th scope="col" className="hidden w-14 text-right sm:table-cell">Jml</th>
            <th scope="col" className="hidden w-32 text-right sm:table-cell">Harga</th>
            <th scope="col" className="w-32 text-right">Jumlah</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((l) => (
            <tr key={l.title} className="border-b border-ink/15 align-top [&>td]:px-3 [&>td]:py-2.5">
              <td>
                <p className="font-semibold leading-snug">{l.title}</p>
                <p className="mt-0.5 text-pretty text-[13px] leading-snug text-ink/65">{l.note}</p>
                {l.rate && l.qty > 1 && (
                  <p className={`${num} mt-0.5 text-[13px] text-ink/65 sm:hidden`}>
                    {l.qty} x {l.rate}
                  </p>
                )}
              </td>
              <td className={`${num} hidden text-right sm:table-cell`}>{l.qty}</td>
              <td className={`${num} hidden whitespace-nowrap text-right sm:table-cell`}>{l.rate}</td>
              <td className={`${num} whitespace-nowrap text-right font-semibold`}>{l.rate ? l.amount : included(l.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="ml-auto mt-1 w-full text-[15px] sm:w-80">
        {doc.totals.map((t, i) => (
          <div
            key={t.label}
            className={`flex justify-between gap-4 px-3 py-1.5 ${i === doc.totals.length - 1 ? "border-b-2 border-ink" : "border-b border-ink/15"}`}
          >
            <dt className="text-ink/70">{t.label}</dt>
            <dd className={`${num} font-semibold`}>{t.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Invoice({ doc, token }: { doc: InvoiceDoc; token: string }) {
  const side = doc.open ? <PayHow doc={doc} /> : null;
  return (
    <div
      className={`${plex.className} min-h-dvh bg-white pb-24 text-[15px] text-ink md:bg-canvas md:px-6 md:pb-12 md:pt-6 print:min-h-0 print:bg-white print:p-0`}
    >
      <Actions doc={doc} token={token} className="mx-auto mb-4 hidden max-w-[880px] justify-end gap-2.5 md:flex" />

      <main className="mx-auto max-w-[880px] overflow-hidden bg-white md:rounded-2xl md:shadow-[0_1px_3px_rgb(11_29_63/0.08),0_12px_32px_-12px_rgb(3_105_161/0.25)] print:max-w-none print:shadow-none">
        {/* Letterhead: the blue band of Temantiket, with the logo, the sender and the title. */}
        <header className="bg-ocean px-4 pb-6 pt-5 text-white [print-color-adjust:exact] md:px-12 md:pb-9 md:pt-8">
          <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 border-b border-white/25 pb-4">
            <Logo tone="white" size={32} />
            <div className="text-[13px] leading-snug text-white/80 sm:text-right">
              <p className="font-semibold text-white">{doc.from[0]}</p>
              {doc.from.slice(1).map((l) => (
                <p key={l}>{l}</p>
              ))}
              <p>
                {[doc.contact.site, doc.contact.instagram && `@${doc.contact.instagram}`].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <h1 className="text-[46px] font-bold uppercase leading-[0.9] tracking-[0.04em] md:text-[68px]">Invoice</h1>
            <Stamp doc={doc} />
          </div>
        </header>
        <div className="px-4 pb-6 pt-5 md:px-12 md:pb-10 md:pt-8">
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-[minmax(0,1fr)_19rem]">
            <div className="grid min-w-0 grid-cols-2 gap-x-6 gap-y-3 self-start text-sm">
              <div className="min-w-0">
                <h2 className={label}>Ditagihkan ke</h2>
                <div className="mt-1">
                  <Lines lines={doc.billTo} />
                </div>
              </div>
              <div className="min-w-0">
                <h2 className={label}>Order</h2>
                <div className="mt-1">
                  <Lines lines={doc.order} />
                </div>
              </div>
            </div>
            <dl className="self-start border-y border-ink/25 text-sm">
              {/* The status already stands in the stamp beside the title. */}
              {doc.meta.filter((m) => m.label !== "Status").map((m) => (
                <div key={m.label} className="grid grid-cols-[7rem_minmax(0,1fr)] border-b border-ink/15 last:border-b-0">
                  <dt className="py-1.5 text-ink/60">{m.label}</dt>
                  <dd className={`${num} break-words py-1.5 font-semibold md:text-right`}>{m.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="mt-5">
            <DueBlock doc={doc} />
          </div>
          {doc.trackHref && (
            <Link href={`/lacak/${encodeURIComponent(doc.code)}`} className={`${button} ${outline} mt-3 w-full md:hidden print:hidden`}>
              Lacak proses
            </Link>
          )}

          {doc.trip && <Trip trip={doc.trip} />}

          <Items doc={doc} />

          {(side || doc.payments.length > 0) && (
            <div className={`mt-5 grid gap-4 ${side && doc.payments.length ? "md:grid-cols-2" : ""}`}>
              {side}
              {doc.payments.length > 0 && <Payments doc={doc} />}
            </div>
          )}

          {doc.guides.map((g) => (
            <Guide key={g.title} guide={g} />
          ))}

          <div className={`mt-5 grid gap-4 ${doc.sign ? "md:grid-cols-[minmax(0,1fr)_15rem]" : ""}`}>
            <Box title="Catatan">
              <ol className="list-decimal space-y-1 pl-4 text-pretty text-sm leading-snug text-ink/80 marker:text-ink/50">
                {doc.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ol>
              <p className="mt-2 flex flex-wrap gap-x-5 text-sm print:hidden">
                <a href={doc.waHref} target="_blank" rel="noopener noreferrer" className="py-1.5 font-semibold text-brand-700 underline underline-offset-4">
                  Tanya lewat WhatsApp
                </a>
                <Link href="/syarat#refund" className="py-1.5 font-semibold text-brand-700 underline underline-offset-4">
                  Aturan refund
                </Link>
              </p>
            </Box>
            {doc.sign && (
              <section className="flex flex-col justify-end text-sm">
                <h2 className={label}>Hormat saya</h2>
                {/* The company stamp lies over the signature, as on paper. */}
                <div className="relative mt-1 h-28">
                  {doc.sign.image && (
                    // eslint-disable-next-line @next/next/no-img-element -- a data URL, so it has no address of its own
                    <img src={doc.sign.image} alt={`Tanda tangan ${doc.sign.name}`} className="h-24 w-full object-contain object-left" />
                  )}
                  <CompanyStamp className="absolute left-10 top-1/2 size-[112px] -translate-y-1/2 -rotate-[9deg]" />
                </div>
                <p className="border-t border-ink pt-1.5 font-semibold">{doc.sign.name}</p>
                {doc.sign.lines.map((l) => (
                  <p key={l} className="text-balance leading-snug text-ink/70">{l}</p>
                ))}
              </section>
            )}
          </div>

          <footer className="mt-8 flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-t-2 border-ink pt-3 text-[13px] text-ink/70">
            <p className="font-semibold text-brand-800">Terima kasih sudah percaya Temantiket.</p>
            <p className={num}>
              {doc.number} · {doc.contact.wa}
            </p>
          </footer>
        </div>
      </main>

      <Actions
        doc={doc}
        token={token}
        className="fixed inset-x-0 bottom-0 z-10 flex gap-2.5 border-t border-ink/10 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 *:flex-1 md:hidden"
      />
    </div>
  );
}

export default async function InvoicePage({ params, searchParams }: PageProps<"/invoice/[token]">) {
  const { token } = await params;
  const o = await findPayOrder(token);
  if (!o) notFound();
  const settings = await getSettings();
  if (!(await canOpenInvoice(token, settings.invoicePassword))) {
    const { salah } = await searchParams;
    return (
      <Locked
        token={token}
        wrong={typeof salah === "string" ? salah : undefined}
        numeric={/^\d+$/.test(settings.invoicePassword)}
      />
    );
  }
  return <Invoice doc={await invoiceDoc(o, token, settings)} token={token} />;
}
