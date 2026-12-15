import { readFileSync } from "node:fs";
import path from "node:path";
import { bankLogo } from "@/lib/bank-logo";
import { Document, Font, Image, Link, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { InvoiceDoc } from "@/lib/invoice-doc";

// Read at run time, so next.config.ts adds these files to the server bundle.
const font = (file: string) => path.join(process.cwd(), "src/assets/fonts", file);
Font.register({
  family: "Inter",
  fonts: [
    { src: font("Inter_400Regular.ttf"), fontWeight: 400 },
    { src: font("Inter_600SemiBold.ttf"), fontWeight: 600 },
    { src: font("Inter_700Bold.ttf"), fontWeight: 700 },
  ],
});
Font.register({ family: "Geist Mono", src: font("GeistMono_500Medium.ttf"), fontWeight: 500 });
// Names and codes are never cut with a hyphen.
Font.registerHyphenationCallback((word) => [word]);

// As bytes: a Windows path (D:\...) is taken for a web address by react-pdf.
const logo = { data: readFileSync(path.join(process.cwd(), "public/brand/logo-blue.png")), format: "png" as const };
const pngOf = (file: string) => ({ data: readFileSync(path.join(process.cwd(), file)), format: "png" as const });

// Same blues as the website (globals.css): bg-ocean, brand-100, ink.
const BLUE = "#0369a1";
const PALE = "#e0f0fe";
const INK = "#0b1d3f";
const SOFT = "#4a5a70";
const RULE = "#dbe4ef";

const s = StyleSheet.create({
  page: { paddingTop: 34, paddingBottom: 60, paddingHorizontal: 42, fontFamily: "Inter", fontSize: 9.5, lineHeight: 1.45, color: INK },
  mono: { fontFamily: "Geist Mono", fontWeight: 500 },
  row: { flexDirection: "row" },
  between: { flexDirection: "row", justifyContent: "space-between" },
  label: { fontSize: 7.5, fontWeight: 700, lineHeight: 1.2, letterSpacing: 1, color: BLUE, marginBottom: 5 },
  soft: { color: SOFT },
  // Line height is inherited in points, so small text sets its own.
  small: { fontSize: 8, lineHeight: 1.35 },
  bold: { fontWeight: 600 },
  head: { backgroundColor: PALE, borderRadius: 5, paddingVertical: 8, paddingHorizontal: 12, marginTop: 18, fontSize: 7.5, lineHeight: 1.2, fontWeight: 700, letterSpacing: 0.8 },
  item: { paddingVertical: 6, paddingHorizontal: 12, borderBottomWidth: 0.75, borderBottomColor: RULE },
  cDesc: { flex: 1, paddingRight: 14 },
  cQty: { width: 34, textAlign: "right" },
  cRate: { width: 94, textAlign: "right" },
  cAmount: { width: 100, textAlign: "right" },
  due: { backgroundColor: BLUE, color: "#ffffff", borderRadius: 6, paddingVertical: 12, paddingHorizontal: 12, marginTop: 8 },
  footer: { position: "absolute", left: 42, right: 42, top: 786, flexDirection: "row", justifyContent: "space-between", paddingTop: 10, borderTopWidth: 0.75, borderTopColor: RULE, fontSize: 8, color: SOFT },
});

function Block({ label, lines, style }: { label: string; lines: string[]; style: { width: string; paddingRight?: number } }) {
  return (
    <View style={style}>
      <Text style={s.label}>{label}</Text>
      {lines.map((l, i) => (
        <Text key={i}>{l}</Text>
      ))}
    </View>
  );
}

function Flights({ trip }: { trip: NonNullable<InvoiceDoc["trip"]> }) {
  return (
    <View style={{ marginTop: 18 }}>
      <Text style={s.label}>RENCANA PERJALANAN</Text>
      {trip.flights.map((f, i) => (
        <View key={i} wrap={false}>
          <View style={[s.row, { paddingVertical: 5 }]}>
            <Text style={{ width: 74, fontWeight: 600 }}>{f.date}</Text>
            {[f.from, f.to].map((p, n) => (
              <View key={n} style={{ width: 142, paddingRight: 10 }}>
                <Text>
                  <Text style={s.mono}>{p.time}</Text>
                  <Text style={s.bold}>{`  ${p.code}`}</Text>
                  {` ${p.city}`}
                </Text>
                <Text style={[s.soft, s.small]}>
                  {[p.airport, n === 1 && f.to.date].filter(Boolean).join(", ")}
                </Text>
              </View>
            ))}
            <View style={{ flex: 1, alignItems: "flex-end" }}>
              <Text style={s.bold}>{f.flight}</Text>
              {f.duration && <Text style={[s.soft, s.small]}>{f.duration}</Text>}
            </View>
          </View>
          {f.transit && (
            <View style={{ backgroundColor: PALE, borderRadius: 4, paddingVertical: 4, paddingHorizontal: 8 }}>
              <Text style={{ fontSize: 8, lineHeight: 1.2 }}>{f.transit}</Text>
            </View>
          )}
        </View>
      ))}
      {trip.facts.length > 0 && (
        <View style={[s.row, { marginTop: trip.flights.length ? 6 : 0, gap: 14 }]}>
          {trip.facts.map((f) => (
            <View key={f.label} style={{ flex: 1 }}>
              <Text style={[s.soft, s.small]}>{f.label}</Text>
              <Text>{f.value}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function InvoicePdf({ doc }: { doc: InvoiceDoc }) {
  return (
    <Document title={`Invoice ${doc.number}`} author="Temantiket" language="id">
      <Page size="A4" style={s.page}>
        <View style={s.footer} fixed>
          <Text>
            {[doc.contact.site, doc.contact.instagram && `@${doc.contact.instagram}`, doc.contact.wa].filter(Boolean).join("  ·  ")}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Halaman ${pageNumber} dari ${totalPages}`} />
        </View>

        <View style={[s.between, { alignItems: "center" }]}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt */}
          <Image src={logo} style={{ width: 132, height: 31 }} />
          {doc.trackHref && (
            <Link src={doc.trackHref} style={{ color: "#ffffff", backgroundColor: BLUE, borderRadius: 12, paddingVertical: 6, paddingHorizontal: 14, fontSize: 9, lineHeight: 1.2, fontWeight: 600, textDecoration: "none" }}>
              Lacak proses
            </Link>
          )}
        </View>

        <View style={[s.between, { marginTop: doc.guides.length ? 12 : 20, alignItems: "flex-end" }]}>
          <Text style={{ fontSize: doc.guides.length ? 42 : 50, fontWeight: 700, letterSpacing: -2, lineHeight: 1 }}>Invoice</Text>
          <View style={{ width: 230 }}>
            {doc.meta.map((m) => (
              <View key={m.label} style={[s.between, { marginTop: 3 }]}>
                <Text style={s.soft}>{m.label}</Text>
                <Text style={s.mono}>{m.value}</Text>
              </View>
            ))}
          </View>
        </View>
        <View style={{ height: 1, backgroundColor: INK, marginTop: 16, marginBottom: 14 }} />

        <View style={s.row}>
          <Block label="DARI" lines={doc.from} style={{ width: "34%", paddingRight: 12 }} />
          <Block label="DITAGIHKAN KE" lines={doc.billTo} style={{ width: "34%", paddingRight: 12 }} />
          <Block label="ORDER" lines={doc.order} style={{ width: "32%" }} />
        </View>

        {doc.trip && <Flights trip={doc.trip} />}

        <View style={[s.row, s.head]}>
          <Text style={s.cDesc}>RINCIAN</Text>
          <Text style={s.cQty}>JML</Text>
          <Text style={s.cRate}>HARGA</Text>
          <Text style={s.cAmount}>JUMLAH</Text>
        </View>
        {doc.lines.map((l) => (
          <View key={l.title} style={[s.row, s.item]} wrap={false}>
            <View style={s.cDesc}>
              <Text style={[s.bold, { fontSize: 11 }]}>{l.title}</Text>
              <Text style={[s.soft, s.small, { fontSize: 8.5 }]}>{l.note}</Text>
            </View>
            {l.rate && <Text style={[s.cQty, s.mono]}>{l.qty}</Text>}
            {l.rate && <Text style={[s.cRate, s.mono]}>{l.rate}</Text>}
            <Text style={l.rate ? [s.cAmount, s.mono] : [s.cAmount, s.soft]}>{l.rate || l.qty === 1 ? l.amount : `${l.qty} orang, termasuk`}</Text>
          </View>
        ))}

        <View style={[s.between, { marginTop: 14 }]}>
          <View style={{ width: "48%" }}>
            {doc.open && (
              <View style={{ marginBottom: 8 }}>
                <Text style={s.label}>CARA BAYAR</Text>
                {doc.bank.map((b) => {
                  const bank = bankLogo(b);
                  return (
                    <View key={b}>
                      {bank && (
                        // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt
                        <Image src={pngOf(bank.png)} style={{ width: 72, height: 21, marginTop: 4, marginBottom: 3 }} />
                      )}
                      <Text style={s.bold}>{b}</Text>
                    </View>
                  );
                })}
                {doc.holder && <Text>a.n. {doc.holder}</Text>}
                {doc.payNotes.map((n) => (
                  <Text key={n}>{n}</Text>
                ))}
                <Link src={doc.payHref} style={{ color: BLUE, fontWeight: 600, marginTop: 4 }}>
                  Kirim bukti transfer
                </Link>
              </View>
            )}
            {doc.payments.length > 0 && (
              <View style={{ marginBottom: 8 }}>
                <Text style={s.label}>PEMBAYARAN MASUK</Text>
                {doc.payments.map((p, i) => (
                  <View key={i} style={s.between} wrap={false}>
                    <Text>{p.label}</Text>
                    <Text style={s.mono}>{p.value}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={{ width: "46%" }}>
            {doc.totals.map((t) => (
              <View key={t.label} style={[s.between, { paddingHorizontal: 12, marginBottom: 4 }]}>
                <Text style={s.soft}>{t.label}</Text>
                <Text style={s.mono}>{t.value}</Text>
              </View>
            ))}
            <View style={s.due}>
              <View style={[s.between, { alignItems: "center" }]}>
                <Text style={[s.bold, { fontSize: 11 }]}>{doc.due.label}</Text>
                {doc.due.value && <Text style={[s.mono, { fontSize: doc.due.value.length > 13 ? 14.5 : 17, lineHeight: 1.2 }]}>{doc.due.value}</Text>}
              </View>
              {doc.due.rupiah && <Text style={[s.bold, { marginTop: 4 }]}>{doc.due.rupiah}</Text>}
              {doc.due.words && <Text style={{ fontSize: 8.5, marginTop: 3 }}>{doc.due.words}</Text>}
              {doc.due.note && <Text style={{ fontSize: 8.5, marginTop: 3 }}>{doc.due.note}</Text>}
            </View>
          </View>
        </View>

        {doc.guides.map((g) => (
          <View key={g.title} style={{ marginTop: 12 }} wrap={false}>
            <Text style={s.label}>{g.title.toUpperCase()}</Text>
            <View style={[s.row, { gap: 14 }]}>
              {g.items.map((it) => (
                <View key={it.title} style={{ flex: 1 }}>
                  <Text style={[s.bold, { fontSize: 9, lineHeight: 1.35 }]}>{it.title}</Text>
                  <Text style={[s.soft, s.small]}>{it.body}</Text>
                  {it.when && <Text style={[s.small, s.bold, { color: BLUE, marginTop: 2 }]}>{it.when}</Text>}
                </View>
              ))}
            </View>
          </View>
        ))}

        <View style={[s.between, { marginTop: 12 }]} wrap={false}>
          <View style={{ flex: 1, paddingRight: 24 }}>
            <Text style={s.label}>CATATAN</Text>
            {doc.notes.map((n) => (
              <Text key={n} style={[s.soft, s.small, { marginBottom: 2 }]}>
                {n}
              </Text>
            ))}
            <Text style={{ fontSize: 15, fontWeight: 700, letterSpacing: -0.4, lineHeight: 1.2, marginTop: 12 }}>Terima kasih sudah percaya Temantiket.</Text>
          </View>
          {doc.sign && (
            <View style={{ width: 170 }}>
              <Text style={s.label}>HORMAT SAYA</Text>
              {doc.sign.image && (
                // eslint-disable-next-line jsx-a11y/alt-text -- react-pdf's Image has no alt
                <Image src={doc.sign.image} style={{ height: 52, maxWidth: 150, objectFit: "contain", objectPosition: "left", alignSelf: "flex-start" }} />
              )}
              <Text style={[s.bold, { marginTop: 3 }]}>{doc.sign.name}</Text>
              {doc.sign.lines.map((l) => (
                <Text key={l} style={[s.soft, s.small]}>
                  {l}
                </Text>
              ))}
            </View>
          )}
        </View>
      </Page>
    </Document>
  );
}

export const invoicePdf = (doc: InvoiceDoc) => renderToBuffer(<InvoicePdf doc={doc} />);
