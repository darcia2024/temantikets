import { bankLogo } from "@/lib/bank-logo";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Logo } from "@/components/logo";
import { canOpenInvoice } from "@/lib/invoice-access";
import { invoiceDoc, type InvoiceDoc } from "@/lib/invoice-doc";
import { orderLinkMetadata } from "@/lib/og-links";
import { findPayOrder } from "@/lib/pay-link";
import { getSettings } from "@/lib/settings";
import { unlockInvoice } from "./actions";

export const metadata = orderLinkMetadata("invoice", "Invoice");

const label = "text-xs font-bold uppercase tracking-[0.12em] text-brand-700";
const num = "font-mono font-medium tabular-nums";
/** Phone: every section reads on the same two columns, so all values start on one line. */
const axis = "grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4";
/** Phone: a rule and the same gap above every section. A computer uses space only. */
const ruled = "mt-6 border-t border-ink/15 pt-6 md:border-0 md:pt-0";
const section = `${ruled} md:mt-10`;
/** The same on a phone, inside a column that already has its place on a computer. */
const inner = `${ruled} md:mt-0`;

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

function Block({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="min-w-0">
      <h2 className={label}>{title}</h2>
      <div className="mt-2 break-words leading-relaxed">
        {lines.map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>
    </div>
  );
}

/** Phone: one row of the invoice, its name on the left and the value on the right. */
function Row({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={`${axis} items-baseline`}>
      <dt className="text-sm leading-6 text-ink/70">{name}</dt>
      <dd className="min-w-0 break-words leading-6">{children}</dd>
    </div>
  );
}

function Trip({ trip }: { trip: NonNullable<InvoiceDoc["trip"]> }) {
  return (
    <section className={section}>
      <h2 className={label}>Rencana perjalanan</h2>
      {trip.flights.length > 0 && (
        <ol className="mt-4 space-y-4 md:mt-2 md:space-y-0 md:divide-y md:divide-ink/15">
          {trip.flights.map((f, i) => (
            <li key={i} className="md:py-3">
              <div className={`${axis} mb-2 font-semibold md:hidden`}>
                <p>{f.date}</p>
                <p>{f.flight}</p>
              </div>
              <div className="space-y-2 md:grid md:grid-cols-[7rem_1fr_1fr_auto] md:gap-4 md:space-y-0">
                <p className="hidden font-semibold md:block">{f.date}</p>
                {[f.from, f.to].map((p, n) => (
                  <div key={n} className={`${axis} md:block`}>
                    <p className={`${num} md:hidden`}>{p.time}</p>
                    <div>
                      <p>
                        <span className={`${num} hidden md:inline`}>{p.time} </span>
                        <span className="font-semibold">{p.code}</span> {p.city}
                      </p>
                      <p className="text-sm text-ink/70">{[p.airport, n === 1 && f.to.date].filter(Boolean).join(", ")}</p>
                    </div>
                  </div>
                ))}
                <div className="hidden text-right md:block">
                  <p className="font-semibold">{f.flight}</p>
                  {f.duration && <p className="text-sm text-ink/70">{f.duration}</p>}
                </div>
              </div>
              {f.duration && (
                <div className={`${axis} mt-2 text-sm text-ink/70 md:hidden`}>
                  <p>Lama terbang</p>
                  <p>{f.duration}</p>
                </div>
              )}
              {f.transit && (
                <p className="mt-3 rounded-lg bg-brand-100 px-3 py-2 text-sm [print-color-adjust:exact] md:mt-2 md:py-1.5">{f.transit}</p>
              )}
            </li>
          ))}
        </ol>
      )}
      {trip.facts.length > 0 && (
        <>
          <dl className="mt-5 space-y-2 md:hidden">
            {trip.facts.map((f) => (
              <Row key={f.label} name={f.label}>{f.value}</Row>
            ))}
          </dl>
          <dl className="mt-3 hidden gap-x-8 gap-y-3 md:grid md:grid-cols-3">
            {trip.facts.map((f) => (
              <div key={f.label}>
                <dt className="text-sm text-ink/70">{f.label}</dt>
                <dd className="break-words">{f.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}

function Guide({ guide }: { guide: InvoiceDoc["guides"][number] }) {
  return (
    <section className={section}>
      <h2 className={label}>{guide.title}</h2>
      <ul className="mt-4 space-y-4 md:mt-3 md:grid md:grid-cols-4 md:gap-x-6 md:space-y-0">
        {guide.items.map((it) =>
          it.when ? (
            <li key={it.title} className={`${axis} md:flex md:flex-col`}>
              <p className="text-sm font-semibold leading-6 text-brand-700 md:order-last md:mt-1">{it.when}</p>
              <div>
                <p className="font-semibold leading-6">{it.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-ink/75">{it.body}</p>
              </div>
            </li>
          ) : (
            <li key={it.title} className={`${axis} md:block`}>
              <p className="text-sm font-semibold leading-relaxed md:text-[15px]">{it.title}</p>
              <p className="text-sm leading-relaxed text-ink/75 md:mt-0.5">{it.body}</p>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

const button =
  "inline-flex min-h-12 items-center justify-center whitespace-nowrap rounded-full px-3 text-center font-semibold md:px-5";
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

function Invoice({ doc, token }: { doc: InvoiceDoc; token: string }) {
  return (
    <div className="min-h-dvh bg-white pb-20 text-[15px] text-ink md:bg-brand-50 md:px-6 md:py-10 print:min-h-0 print:bg-white print:p-0">
      <Actions doc={doc} token={token} className="mx-auto mb-5 hidden max-w-[860px] justify-end gap-3 md:flex" />

      <main className="mx-auto max-w-[860px] bg-white px-5 pb-8 pt-6 md:rounded-xl md:px-14 md:py-14 print:max-w-none print:p-0">
        <Logo size={34} />

        <header className="mt-7 md:mt-10 md:flex md:border-b md:border-ink md:items-end md:justify-between md:gap-10 md:pb-9">
          <h1 className="text-5xl font-bold leading-none tracking-[-0.045em] md:text-7xl lg:text-[88px]">Invoice</h1>
          <dl className="hidden min-w-0 max-w-[22rem] flex-1 space-y-2 md:block">
            {doc.meta.map((m) => (
              <div key={m.label} className="flex items-baseline justify-between gap-4">
                <dt className="shrink-0 text-ink/70">{m.label}</dt>
                <dd className={`${num} text-right`}>{m.value}</dd>
              </div>
            ))}
          </dl>
        </header>

        {/* Phone: what to pay comes first. On a computer it closes the totals, as on paper. */}
        <DueBlock doc={doc} className="mt-5 md:hidden print:hidden" />
        {doc.trackHref && (
          <Link href={`/lacak/${encodeURIComponent(doc.code)}`} className={`${button} ${outline} mt-3 w-full md:hidden print:hidden`}>
            Lacak proses
          </Link>
        )}

        <dl className="mt-6 space-y-2 md:hidden">
          {doc.meta.map((m) => (
            <Row key={m.label} name={m.label}>
              <span className={m.value.length > 22 ? "text-[13px] tracking-tight" : undefined}>{m.value}</span>
            </Row>
          ))}
          {[
            ["Untuk", doc.billTo] as const,
            ["Order", doc.order.slice(0, -1)] as const,
            ["Dari", doc.from] as const,
          ].map(([name, lines]) => (
            <Row key={name} name={name}>
              {lines.map((l, i) => (
                <p key={i} className={i ? "text-ink/70" : "font-semibold"}>{l}</p>
              ))}
            </Row>
          ))}
        </dl>

        <div className="mt-8 hidden grid-cols-3 gap-8 md:grid">
          <Block title="Dari" lines={doc.from} />
          <Block title="Ditagihkan ke" lines={doc.billTo} />
          <Block title="Order" lines={doc.order} />
        </div>

        {doc.trip && <Trip trip={doc.trip} />}

        <section className={`${section} md:hidden`}>
          <h2 className={label}>Rincian</h2>
          <ul className="mt-4 space-y-4">
            {doc.lines.map((l) => (
              <li key={l.title}>
                <div className="flex items-baseline justify-between gap-4">
                  <p className="font-semibold">{l.title}</p>
                  <p className={`shrink-0 ${l.rate ? num : "text-sm text-ink/70"}`}>{l.amount}</p>
                </div>
                <p className="mt-0.5 max-w-[19rem] text-pretty text-sm leading-relaxed text-ink/70">{l.note}</p>
                {l.rate && l.qty > 1 && (
                  <p className={`${num} mt-0.5 text-sm text-ink/70`}>
                    {l.qty} x {l.rate}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>

        <table className="mt-12 hidden w-full md:table">
          <thead className="text-xs font-bold uppercase tracking-[0.1em]">
            <tr className="[&>th]:bg-brand-100 [&>th]:py-3 [print-color-adjust:exact]">
              <th scope="col" className="rounded-l-lg pl-5 text-left">Rincian</th>
              <th scope="col" className="w-16 text-right">Jml</th>
              <th scope="col" className="w-36 text-right">Harga</th>
              <th scope="col" className="w-40 rounded-r-lg pr-5 text-right">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {doc.lines.map((l) => (
              <tr key={l.title} className="border-b border-ink/15 align-top [&>td]:py-4">
                <td className="pl-5 pr-4">
                  <p className="text-[17px] font-semibold">{l.title}</p>
                  <p className="mt-0.5 text-sm text-ink/70">{l.note}</p>
                </td>
                <td className={`${num} text-right`}>{l.qty}</td>
                <td className={`${num} whitespace-nowrap text-right`}>{l.rate}</td>
                <td className={`whitespace-nowrap pr-5 text-right ${l.rate ? num : "text-ink/70"}`}>{l.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 border-t border-ink/15 pt-4 md:mt-6 md:border-0 md:pt-0 md:grid md:grid-cols-[minmax(0,1fr)_340px] md:gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
          <div className="md:order-last">
            <dl className="space-y-2 md:px-5">
              {doc.totals.map((t) => (
                <div key={t.label} className="flex justify-between gap-4">
                  <dt className="text-sm leading-6 text-ink/70 md:text-[15px]">{t.label}</dt>
                  <dd className={num}>{t.value}</dd>
                </div>
              ))}
            </dl>
            <DueBlock doc={doc} className="mt-4 hidden md:block print:block" />
          </div>

          <div className="md:flex md:flex-col md:gap-8">
            {doc.open && (
              <section className={inner}>
                <h2 className={label}>Cara bayar</h2>
                <div className="mt-3 space-y-1 md:mt-2 leading-relaxed">
                  {doc.bank.map((b) => {
                    const logo = bankLogo(b);
                    return (
                      <div key={b}>
                        {logo && (
                          // eslint-disable-next-line @next/next/no-img-element -- small static logo, also printed
                          <img src={logo.web} alt={`Bank ${logo.name}`} width={96} height={28} className="mb-1.5 h-7 w-auto" />
                        )}
                        <p className="break-words font-semibold">{b}</p>
                      </div>
                    );
                  })}
                  {doc.holder && <p>a.n. {doc.holder}</p>}
                  {doc.payNotes.map((n) => (
                    <p key={n}>{n}</p>
                  ))}
                </div>
              </section>
            )}
            {doc.payments.length > 0 && (
              <section className={inner}>
                <h2 className={label}>Pembayaran masuk</h2>
                <ul className="mt-3 md:mt-2 space-y-1.5">
                  {doc.payments.map((p, i) => (
                    <li key={i} className="flex justify-between gap-4">
                      <span>{p.label}</span>
                      <span className={`${num} shrink-0`}>{p.value}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>

        {doc.guides.map((g) => (
          <Guide key={g.title} guide={g} />
        ))}

        <div className="md:mt-10 md:grid md:grid-cols-[minmax(0,1fr)_230px] md:gap-12">
          <section className={inner}>
            <h2 className={label}>Catatan</h2>
            <div className="mt-3 max-w-[70ch] space-y-2 text-pretty text-sm leading-relaxed text-ink/75 md:mt-2 md:space-y-1.5 md:text-[15px]">
              {doc.notes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
            <p className="mt-2 flex flex-wrap gap-x-6 text-sm print:hidden md:text-[15px]">
              <a href={doc.waHref} target="_blank" rel="noopener noreferrer" className="py-2 font-semibold text-brand-700 underline underline-offset-4">
                Tanya lewat WhatsApp
              </a>
              <Link href="/syarat#refund" className="py-2 font-semibold text-brand-700 underline underline-offset-4">
                Aturan refund
              </Link>
            </p>
          </section>
          {doc.sign && (
            <section className={inner}>
              <h2 className={label}>Hormat saya</h2>
              <div className={`mt-4 items-center md:mt-3 md:block ${doc.sign.image ? axis : ""}`}>
                {doc.sign.image && (
                  // eslint-disable-next-line @next/next/no-img-element -- a data URL, so it has no address of its own
                  <img src={doc.sign.image} alt={`Tanda tangan ${doc.sign.name}`} className="h-24 w-full object-contain object-left" />
                )}
                <div className="md:mt-2">
                  <p className="font-semibold md:text-base">{doc.sign.name}</p>
                  {doc.sign.lines.map((l) => (
                    <p key={l} className="text-balance text-sm leading-relaxed text-ink/75">{l}</p>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>

        <p className="mt-10 text-balance text-2xl font-bold tracking-tight md:mt-14 md:text-4xl">
          Terima kasih sudah percaya Temantiket.
        </p>
        <footer className="mt-6 flex flex-wrap justify-between gap-x-5 gap-y-1 border-t border-ink/15 pt-4 md:justify-start md:pt-5 text-sm text-ink/70 md:mt-12">
          <span>{doc.contact.site}</span>
          {doc.contact.instagram && <span>@{doc.contact.instagram}</span>}
          <span className="hidden md:inline">{doc.contact.wa}</span>
        </footer>
      </main>

      <Actions
        doc={doc}
        token={token}
        className="fixed inset-x-0 bottom-0 z-10 flex gap-2.5 border-t border-ink/10 bg-white px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 *:flex-1 md:hidden"
      />
    </div>
  );
}

function DueBlock({ doc, className }: { doc: InvoiceDoc; className: string }) {
  return (
    <section className={`rounded-xl bg-ocean px-5 py-5 text-white [print-color-adjust:exact] ${className}`}>
      <div className="md:flex md:flex-wrap md:items-center md:justify-between md:gap-x-4 md:gap-y-1">
        <h2 className="font-semibold md:text-[17px]">{doc.due.label}</h2>
        {doc.due.value && <p className={`${num} mt-1 whitespace-nowrap text-[32px] leading-tight tracking-tight md:mt-0 md:text-[28px] md:tracking-normal`}>{doc.due.value}</p>}
      </div>
      {doc.due.rupiah && <p className="mt-1.5 font-semibold">{doc.due.rupiah}</p>}
      {doc.due.words && <p className="mt-1 text-sm text-white/90">{doc.due.words}</p>}
      {doc.due.note && <p className="mt-1.5 text-sm text-white/90">{doc.due.note}</p>}
    </section>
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
