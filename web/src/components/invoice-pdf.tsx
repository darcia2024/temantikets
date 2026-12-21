import { readFileSync } from "node:fs";
import path from "node:path";
import { bankLogo } from "@/lib/bank-logo";
import { Document, Font, Image, Link, Page, Path, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";
import type { ComponentProps, ReactNode } from "react";
import type { InvoiceDoc } from "@/lib/invoice-doc";
import { FACT_ICON, TRIP_ICONS, type TripIcon } from "@/lib/invoice-icons";

// Read at run time, so next.config.ts adds these files to the server bundle.
// The same face as the invoice page on the web: IBM Plex Sans.
const font = (file: string) => path.join(process.cwd(), "src/assets/fonts", file);
Font.register({
  family: "Plex",
  fonts: [
    { src: font("IBMPlexSans-Regular.ttf"), fontWeight: 400 },
    { src: font("IBMPlexSans-Medium.ttf"), fontWeight: 500 },
    { src: font("IBMPlexSans-SemiBold.ttf"), fontWeight: 600 },
    { src: font("IBMPlexSans-Bold.ttf"), fontWeight: 700 },
  ],
});
// Names and codes are never cut with a hyphen.
Font.registerHyphenationCallback((word) => [word]);

// As bytes: a Windows path (D:\...) is taken for a web address by react-pdf.
const pngOf = (file: string) => ({ data: readFileSync(path.join(process.cwd(), file)), format: "png" as const });
const logo = pngOf("public/brand/logo-white.png");
/** The company stamp, drawn once by scripts/make-stamp.mts; the web page shows the same one. */
const stamp = pngOf("public/brand/stamp.png");
/** The green LUNAS stamp of a settled invoice, the same one the web page shows. */
const lunas = pngOf("public/brand/lunas.png");

// Same colours as the invoice page (globals.css): bg-ocean, brand-600/800, ink.
const BLUE = "#0369a1";
const ICON = "#0284c7";
const DEEP = "#075a8c";
const INK = "#0b1d3f";
const SOFT = "#5b6b80";
const RULE = "#d5dde8";
const PAD = 36;

const s = StyleSheet.create({
  page: { paddingBottom: 44, fontFamily: "Plex", fontSize: 9, lineHeight: 1.4, color: INK },
  row: { flexDirection: "row" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  label: { fontSize: 6.8, fontWeight: 600, lineHeight: 1.2, letterSpacing: 1.1, color: DEEP },
  section: { marginTop: 9 },
  sectionHead: { borderBottomWidth: 0.75, borderBottomColor: "#b9c4d3", paddingBottom: 3, marginBottom: 5 },
  soft: { color: SOFT },
  small: { fontSize: 7.8, lineHeight: 1.3 },
  semi: { fontWeight: 600 },
  num: { fontWeight: 600 },
  cDesc: { flex: 1, paddingRight: 12 },
  cQty: { width: 34, textAlign: "right" },
  cRate: { width: 92, textAlign: "right" },
  cAmount: { width: 96, textAlign: "right" },
  footer: {
    position: "absolute",
    left: PAD,
    right: PAD,
    top: 806,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 6,
    borderTopWidth: 1.2,
    borderTopColor: INK,
    fontSize: 7.8,
    color: SOFT,
  },
});

/** A part of the sheet: a small heading over a thin rule, as on the web page. */
function Section({ title, children, style }: { title: string; children: ReactNode; style?: ComponentProps<typeof View>["style"] }) {
  return (
    <View style={[s.section, ...(style ? [style].flat() : [])]} wrap={false}>
      <View style={s.sectionHead}>
        <Text style={s.label}>{title.toUpperCase()}</Text>
      </View>
      {children}
    </View>
  );
}

function Icon({ name, size = 10, color = ICON }: { name: TripIcon; size?: number; color?: string }) {
  return (
    <Svg viewBox="0 0 24 24" style={{ width: size, height: size }}>
      <Path d={TRIP_ICONS[name]} stroke={color} strokeWidth={1.7} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The state of the invoice, stamped on the blue band. */
function StatusStamp({ doc }: { doc: InvoiceDoc }) {
  const status = doc.meta.find((m) => m.label === "Status")?.value ?? "Menunggu pembayaran";
  const paid = status === "Lunas";
  return (
    <View
      style={{
        borderWidth: 1.2,
        borderColor: "#ffffff",
        borderRadius: 3,
        paddingVertical: 2.5,
        paddingHorizontal: 7,
        backgroundColor: paid ? "#ffffff" : undefined,
      }}
    >
      <Text style={{ fontSize: 7.5, fontWeight: 700, letterSpacing: 1.2, lineHeight: 1.2, color: paid ? DEEP : "#ffffff" }}>
        {status.toUpperCase()}
      </Text>
    </View>
  );
}

function Lines({ lines }: { lines: string[] }) {
  return (
    <View>
      {lines.map((l, i) => (
        <Text key={i} style={i ? s.soft : s.semi}>
          {l}
        </Text>
      ))}
    </View>
  );
}

function Trip({ trip }: { trip: NonNullable<InvoiceDoc["trip"]> }) {
  return (
    <Section title="Rencana perjalanan">
      {trip.flights.map((f, i) => (
        <View key={i} wrap={false} style={{ paddingVertical: 4, borderBottomWidth: i < trip.flights.length - 1 ? 0.5 : 0, borderBottomColor: RULE }}>
          <View style={[s.row, { alignItems: "flex-start" }]}>
            <View style={[s.row, { width: 104, alignItems: "center", gap: 5 }]}>
              <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 0.75, borderColor: "#7fb3d9", alignItems: "center", justifyContent: "center" }}>
                <Icon name="plane" size={8.5} />
              </View>
              <Text style={s.semi}>{f.date}</Text>
            </View>
            {[f.from, f.to].map((p, n) => (
              <View key={n} style={[s.row, { flex: 1, gap: 5, paddingRight: 8 }]}>
                <View style={{ marginTop: 1.5 }}>
                  <Icon name={n ? "landing" : "takeoff"} size={10} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text>
                    <Text style={s.semi}>{`${p.time} ${p.code}`}</Text>
                    {` ${p.city}`}
                  </Text>
                  <Text style={[s.soft, s.small]}>{[p.airport, n === 1 && f.to.date].filter(Boolean).join(", ")}</Text>
                </View>
              </View>
            ))}
            <View style={{ width: 70, alignItems: "flex-end" }}>
              <Text style={s.semi}>{f.flight}</Text>
              {f.duration && (
                <View style={[s.row, { alignItems: "center", gap: 2.5 }]}>
                  <Icon name="clock" size={7.5} />
                  <Text style={[s.soft, s.small]}>{f.duration}</Text>
                </View>
              )}
            </View>
          </View>
          {f.transit && (
            <View
              style={[
                s.row,
                {
                  alignSelf: "flex-start",
                  alignItems: "center",
                  gap: 4,
                  marginTop: 4,
                  marginLeft: 104,
                  borderWidth: 0.75,
                  borderStyle: "dashed",
                  borderColor: "#7fb3d9",
                  borderRadius: 8,
                  paddingVertical: 2,
                  paddingHorizontal: 7,
                },
              ]}
            >
              <Icon name="clock" size={8} />
              <Text style={[s.small, { color: SOFT }]}>{f.transit}</Text>
            </View>
          )}
        </View>
      ))}
      {trip.facts.length > 0 && (
        <View style={[s.row, { gap: 12, marginTop: 4, paddingTop: trip.flights.length ? 5 : 0, borderTopWidth: trip.flights.length ? 0.5 : 0, borderTopColor: RULE }]}>
          {trip.facts.map((f) => (
            <View key={f.label} style={[s.row, { flex: 1, gap: 5 }]}>
              <View style={{ marginTop: 1.5 }}>
                <Icon name={FACT_ICON[f.label] ?? "plane"} size={10} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.soft, s.small]}>{f.label}</Text>
                <Text style={{ fontWeight: 500 }}>{f.value}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </Section>
  );
}

function Items({ doc }: { doc: InvoiceDoc }) {
  return (
    <View style={{ marginTop: 11 }}>
      <View style={[s.row, { borderTopWidth: 1.2, borderBottomWidth: 1.2, borderColor: INK, paddingVertical: 4, paddingHorizontal: 8 }]}>
        <Text style={[s.label, s.cDesc]}>RINCIAN</Text>
        <Text style={[s.label, s.cQty]}>JML</Text>
        <Text style={[s.label, s.cRate]}>HARGA</Text>
        <Text style={[s.label, s.cAmount]}>JUMLAH</Text>
      </View>
      {doc.lines.map((l) => (
        <View key={l.title} style={[s.row, { paddingVertical: 5, paddingHorizontal: 8, borderBottomWidth: 0.5, borderBottomColor: RULE }]} wrap={false}>
          <View style={s.cDesc}>
            <Text style={[s.semi, { fontSize: 9.5 }]}>{l.title}</Text>
            <Text style={[s.soft, s.small]}>{l.note}</Text>
          </View>
          <Text style={s.cQty}>{l.qty}</Text>
          <Text style={s.cRate}>{l.rate ?? ""}</Text>
          {l.rate ? (
            <Text style={[s.cAmount, s.num]}>{l.amount}</Text>
          ) : (
            <Text style={[s.cAmount, { fontSize: 7, fontWeight: 600, letterSpacing: 0.9, color: SOFT, marginTop: 1 }]}>{l.amount.toUpperCase()}</Text>
          )}
        </View>
      ))}
      <View style={{ alignSelf: "flex-end", width: 220, marginTop: 1 }}>
        {doc.totals.map((t, i) => (
          <View
            key={t.label}
            style={[
              s.between,
              {
                paddingVertical: 3,
                paddingHorizontal: 8,
                borderBottomWidth: i === doc.totals.length - 1 ? 1.2 : 0.5,
                borderBottomColor: i === doc.totals.length - 1 ? INK : RULE,
              },
            ]}
          >
            <Text style={s.soft}>{t.label}</Text>
            <Text style={s.num}>{t.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function InvoicePdf({ doc }: { doc: InvoiceDoc }) {
  const meta = doc.meta.filter((m) => m.label !== "Status");
  return (
    <Document title={`Invoice ${doc.number}`} author="Temantiket" language="id">
      <Page size="A4" style={s.page}>


        {/* Letterhead: the blue band, as at the top of the invoice page. */}
        <View style={{ backgroundColor: BLUE, color: "#ffffff", paddingHorizontal: PAD, paddingTop: 20, paddingBottom: 16 }}>
          <View style={[s.between, { alignItems: "flex-start", paddingBottom: 10, borderBottomWidth: 0.6, borderBottomColor: "#4f97c4" }]}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt */}
            <Image src={logo} style={{ width: 123, height: 29 }} />
            <View style={{ alignItems: "flex-end", fontSize: 7.8, lineHeight: 1.35 }}>
              <Text style={{ fontWeight: 600 }}>{doc.from[0]}</Text>
              {doc.from.slice(1).map((l) => (
                <Text key={l} style={{ color: "#d6e9f6" }}>
                  {l}
                </Text>
              ))}
              <Text style={{ color: "#d6e9f6" }}>
                {[doc.contact.site, doc.contact.instagram && `@${doc.contact.instagram}`].filter(Boolean).join(" · ")}
              </Text>
            </View>
          </View>
          <View style={[s.between, { alignItems: "flex-end", marginTop: 10 }]}>
            <Text style={{ fontSize: 34, fontWeight: 700, letterSpacing: 1.4, lineHeight: 0.95 }}>INVOICE</Text>
            <View style={{ alignItems: "flex-end", gap: 5 }}>
              <StatusStamp doc={doc} />
              {doc.trackHref && (
                <Link src={doc.trackHref} style={{ color: "#ffffff", fontSize: 7.8, fontWeight: 600, textDecoration: "underline" }}>
                  Lacak proses
                </Link>
              )}
            </View>
          </View>
        </View>

        <View style={{ paddingHorizontal: PAD, paddingTop: 12 }}>
          <View style={[s.between, { alignItems: "flex-start" }]}>
            <View style={[s.row, { flex: 1, paddingRight: 24, gap: 16 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[s.label, { marginBottom: 3 }]}>DITAGIHKAN KE</Text>
                <Lines lines={doc.billTo} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[s.label, { marginBottom: 3 }]}>ORDER</Text>
                <Lines lines={doc.order} />
              </View>
            </View>
            <View style={{ width: 200, borderTopWidth: 0.75, borderBottomWidth: 0.75, borderColor: "#b9c4d3" }}>
              {meta.map((m, i) => (
                <View key={m.label} style={[s.between, { paddingVertical: 3, borderTopWidth: i ? 0.5 : 0, borderTopColor: RULE }]}>
                  <Text style={s.soft}>{m.label}</Text>
                  <Text style={s.num}>{m.value}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* What to pay, outlined in blue. */}
          <View style={{ marginTop: 10, borderWidth: 1.5, borderColor: BLUE, borderRadius: 6, paddingVertical: 7, paddingHorizontal: 11 }} wrap={false}>

            <View style={[s.between, { alignItems: "center" }]}>
              <Text style={{ fontSize: 8.5, fontWeight: 600, letterSpacing: 1, color: DEEP }}>{doc.due.label.toUpperCase()}</Text>
              {doc.due.value && (
                <View style={{ position: "relative" }}>
                  <Text style={{ fontSize: 19, fontWeight: 700, color: DEEP, lineHeight: 1.15 }}>{doc.due.value}</Text>
                  {doc.paid && (
                    // The green LUNAS stamp sits just left of the amount, never over it, as on the web page.
                    // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt
                    <Image src={lunas} style={{ position: "absolute", right: "100%", top: "50%", width: 84, height: 39, marginRight: 12, marginTop: -19.5, opacity: 0.9, transform: "rotate(-8deg)" }} />
                  )}
                </View>
              )}
            </View>
            {(doc.due.rupiah || doc.due.words || doc.due.note) && (
              <View style={{ marginTop: 4, paddingTop: 4, borderTopWidth: 0.5, borderTopColor: RULE }}>
                {doc.due.rupiah && <Text style={s.semi}>{doc.due.rupiah}</Text>}
                {doc.due.words && <Text style={[s.soft, s.small]}>{doc.due.words.charAt(0).toUpperCase() + doc.due.words.slice(1)}</Text>}
                {doc.due.note && <Text style={[s.soft, s.small]}>{doc.due.note}</Text>}
              </View>
            )}
          </View>

          {doc.trip && <Trip trip={doc.trip} />}

          <Items doc={doc} />

          {(doc.open || doc.payments.length > 0) && (
            <View style={[s.row, { gap: 20 }]}>
              {doc.open && (
                <Section title="Cara bayar" style={{ flex: 1 }}>
                  {doc.bank.map((b) => {
                    const bank = bankLogo(b);
                    return (
                      <View key={b} style={[s.row, { alignItems: "center", gap: 6, marginBottom: 2 }]}>
                        {bank && (
                          // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt
                          <Image src={pngOf(bank.png)} style={{ width: 54, height: 16 }} />
                        )}
                        <Text style={[s.semi, { fontSize: 9.5 }]}>{b}</Text>
                      </View>
                    );
                  })}
                  {doc.holder && (
                    <Text>
                      a.n. <Text style={s.semi}>{doc.holder}</Text>
                    </Text>
                  )}
                  {doc.payNotes.map((n) => (
                    <Text key={n} style={[s.soft, s.small]}>
                      {n}
                    </Text>
                  ))}
                  <Link src={doc.payHref} style={{ color: BLUE, fontWeight: 600, marginTop: 3 }}>
                    Kirim bukti transfer
                  </Link>
                </Section>
              )}
              {doc.payments.length > 0 && (
                <Section title="Pembayaran masuk" style={{ flex: 1 }}>
                  {doc.payments.map((p, i) => (
                    <View key={i} style={[s.between, { paddingVertical: 2, borderTopWidth: i ? 0.5 : 0, borderTopColor: RULE }]} wrap={false}>
                      <Text>{p.label}</Text>
                      <Text style={s.num}>{p.value}</Text>
                    </View>
                  ))}
                </Section>
              )}
            </View>
          )}

          {doc.guides.map((g) => (
            <Section key={g.title} title={g.title}>
              <View style={[s.row, { gap: 12 }]}>
                {g.items.map((it, i) => (
                  <View key={it.title} style={[s.row, { flex: 1, gap: 5 }]}>
                    <View style={{ width: 13, height: 13, borderRadius: 6.5, borderWidth: 1, borderColor: BLUE, alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontSize: 6.8, fontWeight: 700, color: BLUE, lineHeight: 1 }}>{i + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.semi, { fontSize: 8.4, lineHeight: 1.3 }]}>{it.title}</Text>
                      {it.when && <Text style={[s.small, { color: BLUE, fontWeight: 500 }]}>{it.when}</Text>}
                      <Text style={[s.soft, s.small]}>{it.body}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </Section>
          ))}

          <View style={[s.row, { gap: 22, alignItems: "flex-end" }]} wrap={false}>
            <Section title="Catatan" style={{ flex: 1 }}>
              {doc.notes.map((n, i) => (
                <View key={n} style={[s.row, { marginBottom: 1.5 }]}>
                  <Text style={[s.small, { width: 10, color: SOFT }]}>{i + 1}.</Text>
                  <Text style={[s.small, { flex: 1, color: "#3a4a60" }]}>{n}</Text>
                </View>
              ))}
            </Section>
            {doc.sign && (
              <View style={{ width: 160 }}>
                <Text style={s.label}>HORMAT SAYA</Text>
                {/* The company stamp lies over the signature, as on paper. */}
                <View style={{ height: 60, marginTop: 2, position: "relative" }}>
                  {doc.sign.image && (
                    // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt
                    <Image src={doc.sign.image} style={{ height: 52, maxWidth: 120, marginTop: 4, objectFit: "contain", objectPosition: "left" }} />
                  )}
                  {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt */}
                  <Image src={stamp} style={{ position: "absolute", left: 36, top: 2, width: 58, height: 58, opacity: 0.9, transform: "rotate(-9deg)" }} />
                </View>
                <View style={{ borderTopWidth: 0.75, borderTopColor: INK, paddingTop: 3 }}>
                  <Text style={s.semi}>{doc.sign.name}</Text>
                  {doc.sign.lines.map((l) => (
                    <Text key={l} style={[s.soft, s.small]}>
                      {l}
                    </Text>
                  ))}
                </View>
              </View>
            )}
          </View>
        </View>
        <View style={s.footer} fixed>
          <Text style={{ color: DEEP, fontWeight: 600 }}>Terima kasih sudah percaya Temantiket.</Text>
          <Text render={({ pageNumber, totalPages }) => `${doc.number} · ${doc.contact.wa}${totalPages > 1 ? ` · Halaman ${pageNumber} dari ${totalPages}` : ""}`} />
        </View>
      </Page>
    </Document>
  );
}

export const invoicePdf = (doc: InvoiceDoc) => renderToBuffer(<InvoicePdf doc={doc} />);
