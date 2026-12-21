import { ticketTrackable } from "@/lib/lacak";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { FlightSegment } from "@/db/schema";
import { otbTime, studentVisaTime } from "./business";
import { billNow } from "./invoice";
import { getSignature } from "./invoice-sign";
import { AIRPORTS, airportCity, flightsToCairo, fmtDuration, fmtLocal, segmentInstant } from "./itinerary";
import { fmtMoney } from "./money";
import type { findPayOrder } from "./pay-link";
import { orderBalance, targetIs } from "./payments";
import { displayWa } from "./phone";
import type { Settings } from "./settings";
import { STUDENT_VISA_NAME } from "./student-visa";
import { terbilang } from "./terbilang";
import { fmtDate, fmtDateTime, fmtDepart, TZ_CAIRO } from "./time";
import { appUrl, waLink } from "./wa";

const kindLabel: Record<string, string> = {
  dp: "DP",
  pelunasan: "Pelunasan",
  penuh: "Pembayaran penuh",
  refund: "Refund",
};

/** `rate` is null for a part of the service that is already in the price. */
export type InvoiceLine = { title: string; note: string; qty: number; rate: string | null; amount: string };

type Stop = { time: string; code: string; city: string; airport: string };
export type InvoiceFlight = {
  date: string;
  from: Stop;
  to: Stop & { date: string | null };
  duration: string | null;
  flight: string;
  /** "Transit di Dubai 5j 10m", when the next flight connects here. */
  transit: string | null;
};

/** One invoice, ready to show. The web page and the PDF both read this, so they always agree. */
export type InvoiceDoc = {
  number: string;
  code: string;
  meta: { label: string; value: string }[];
  from: string[];
  billTo: string[];
  order: string[];
  trip: { flights: InvoiceFlight[]; facts: { label: string; value: string }[] } | null;
  lines: InvoiceLine[];
  totals: { label: string; value: string }[];
  /** The blue block: what is asked now, or that everything is paid. */
  due: { label: string; value: string | null; rupiah: string | null; words: string | null; note: string | null };
  /** There is still something to pay. */
  open: boolean;
  /** Everything is paid: the invoice gets the green LUNAS stamp. */
  paid: boolean;
  bank: string[];
  /** Name on the bank accounts, unless the accounts already say it. */
  holder: string | null;
  /** Who stands behind the invoice. `image` is a PNG data URL. */
  sign: { name: string; lines: string[]; image: string | null } | null;
  payNotes: string[];
  payments: { label: string; value: string }[];
  /** What happens next and which papers are needed. */
  guides: { title: string; items: { title: string; body: string; when?: string }[] }[];
  notes: string[];
  contact: { site: string; wa: string; instagram: string | null };
  waHref: string;
  payHref: string;
  /** Public page that shows how far the order is; null while there is nothing to follow yet. */
  trackHref: string | null;
};

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type PayOrder = NonNullable<Awaited<ReturnType<typeof findPayOrder>>>;

function flightRows(segments: FlightSegment[]): InvoiceFlight[] {
  return segments.map((s, i) => {
    const next = segments[i + 1];
    const dep = fmtLocal(s.depart);
    const arr = fmtLocal(s.arrive);
    const landed = segmentInstant(s.to, s.arrive);
    const leaves = next && next.from === s.to ? segmentInstant(next.from, next.depart) : null;
    // A stay of a day or more is the destination, not a transit.
    const connects = landed && leaves && leaves.getTime() - landed.getTime() < 24 * 3_600_000;
    const wait = connects ? fmtDuration(landed, leaves) : null;
    const stop = (code: string, time: string) => ({
      time,
      code,
      city: airportCity(code),
      airport: AIRPORTS[code]?.name ?? "",
    });
    return {
      date: dep.date,
      from: stop(s.from, dep.time),
      to: { ...stop(s.to, arr.time), date: arr.date === dep.date ? null : arr.date },
      duration: fmtDuration(segmentInstant(s.from, s.depart), landed),
      flight: [s.airline, s.flightNo].filter(Boolean).join(" "),
      transit: wait ? `Transit di ${airportCity(s.to)} ${wait}` : null,
    };
  });
}

export async function invoiceDoc(o: PayOrder, token: string, settings: Settings): Promise<InvoiceDoc> {
  const db = await getDb();
  const order = o.kind === "booking" ? o.b : o.kind === "voa" ? o.v : o.s;
  const target =
    o.kind === "booking"
      ? { bookingId: order.id }
      : o.kind === "voa"
        ? { voaId: order.id }
        : { studentVisaId: order.id };
  const [customer, balance, payments, applicant, travellers] = await Promise.all([
    db.query.customers.findFirst({
      where: eq(schema.customers.id, order.customerId),
      columns: { name: true },
    }),
    orderBalance(target, settings),
    db
      .select()
      .from(schema.payments)
      .where(targetIs(schema.payments, target))
      .orderBy(asc(schema.payments.receivedAt)),
    o.kind === "student"
      ? db.query.passengers.findFirst({
          where: eq(schema.passengers.id, o.s.passengerId),
          columns: { fullName: true },
        })
      : null,
    db
      .select({ name: schema.passengers.fullName })
      .from(schema.bookingPassengers)
      .innerJoin(schema.passengers, eq(schema.passengers.id, schema.bookingPassengers.passengerId))
      .where(eq(schema.bookingPassengers.bookingId, o.kind === "booking" ? o.b.id : 0))
      .orderBy(asc(schema.passengers.id)),
  ]);
  const bill = billNow(
    { kind: o.kind, status: order.status, payPlan: o.kind === "voa" ? o.v.payPlan : undefined },
    balance,
  );
  const { business } = settings;
  const cancelled = order.status === "batal";
  const open = !cancelled && !!balance.due;
  const money = (n: number | null) => fmtMoney(n, balance.currency);

  /** Quantity and unit price are only shown when they multiply to exactly the amount. */
  const line = (title: string, note: string, qty: number, amount: number | null): InvoiceLine => {
    const rate = amount == null ? null : Math.round((amount / qty) * 100) / 100;
    const exact = rate != null && Math.abs(rate * qty - amount!) < 0.001 && (balance.currency !== "IDR" || rate % 1 === 0);
    return exact
      ? { title, note, qty, rate: money(rate), amount: money(amount) }
      : { title, note, qty: 1, rate: money(amount), amount: money(amount) };
  };
  const included = (title: string, note: string, qty: number): InvoiceLine => ({
    title,
    note,
    qty,
    rate: null,
    amount: "Termasuk",
  });

  // +62 813-1150-6025
  const wa = displayWa(business.ownerWa).replace(/^\+62(\d{3})(\d{4})(\d+)$/, "+62 $1-$2-$3");
  const lines: InvoiceLine[] = [];
  const guides: InvoiceDoc["guides"] = [];
  const notes: string[] = [];
  const billTo = [customer?.name ?? "-"];
  const about: string[] = [];
  let trip: InvoiceDoc["trip"] = null;

  if (o.kind === "voa") {
    const { v } = o;
    about.push("VOA Mesir Express", `${v.pax} orang`);
    const flight = [v.airline, v.flightNo].filter(Boolean).join(" ");
    const arrival = v.arrivalAt && `tiba ${fmtDateTime(v.arrivalAt, TZ_CAIRO)}`;
    const flights = flightRows(flightsToCairo(v.segments));
    if (flights.length) trip = { flights, facts: [] };
    lines.push(
      line("VOA Mesir Express", ["Visa on Arrival Mesir", flight, arrival].filter(Boolean).join(", "), v.pax, balance.total),
      included("OK to Board", "Persetujuan yang diminta maskapai sebelum penumpang VOA boleh terbang ke Mesir", v.pax),
      included(
        "Mandub di gate kedatangan",
        "Petugas kami menunggu di Bandara Kairo, mengurus VOA, dan menemani sampai keluar",
        v.pax,
      ),
    );
    const deposit = balance.total == null ? null : Math.round(balance.total * 50) / 100;
    const later = v.payPlan === "akhir";
    guides.push({
      title: "Alur sampai keluar bandara",
      items: [
        {
          title: later ? "Kirim dokumen" : "Kirim dokumen & DP",
          body:
            "Foto paspor dan tiket tiap penumpang lewat WhatsApp." +
            (later || deposit == null ? "" : ` DP 50% (${money(deposit)}), atau langsung lunas.`),
          when: "Hari pertama",
        },
        {
          title: "OK to Board terbit",
          body: "Kami urus ke maskapai, lalu kirim ke WhatsApp. Simpan di HP dan tunjukkan saat check-in.",
          when: capital(otbTime(business)),
        },
        {
          title: later ? "Pembayaran" : "Pelunasan",
          body: later ? "Seluruh tagihan dibayar sebelum terbang." : "Sisa tagihan dibayar setelah OK to Board terbit.",
          when: "Sebelum berangkat",
        },
        {
          title: "Dijemput Mandub di gate",
          body: "VOA diurus di tempat dan kamu ditemani sampai keluar bandara.",
          when: "Tiba di Kairo",
        },
      ],
    });
    notes.push(
      business.allInNote,
      `Dokumen: foto paspor yang masih berlaku minimal 6 bulan, serta tiket masuk dan keluar Mesir. Pelajar Mesir tidak wajib tiket keluar. Pengajuan paling lambat H-${business.noticeDays} sebelum tiba.`,
      "Tanpa OK to Board, penumpang VOA bisa ditolak saat check-in.",
    );
  } else if (o.kind === "student") {
    about.push(STUDENT_VISA_NAME, "Diurus di Jakarta");
    if (applicant && applicant.fullName !== customer?.name) billTo.push(`Pemohon: ${applicant.fullName}`);
    lines.push(
      line(
        "Pengurusan Visa Entry Student Mesir",
        `Pengajuan, pengawalan, dan pemrosesan berkas ke Kedutaan Mesir di Jakarta, atas nama ${applicant?.fullName ?? "-"}`,
        1,
        balance.total,
      ),
      included("Pemeriksaan berkas", "Paspor, tadaruj dirasi, dan pas foto dicek sebelum diajukan", 1),
      included("Ongkir paspor ke alamat", "Paspor dikirim setelah visa jadi, lengkap dengan nomor resi", 1),
    );
    guides.push(
      {
        title: "Berkas yang disiapkan",
        items: [
          { title: "Paspor", body: "Masih berlaku minimal 6 bulan. Foto halaman data, semua tulisan terbaca." },
          { title: "Tadaruj dirasi", body: "Surat riwayat jenjang studi yang sudah dilegalisir Wizarah Kharijiyah." },
          { title: "Pas foto", body: "Foto terbaru berwarna, latar belakang putih. Cukup file fotonya." },
          { title: "Alamat pengiriman", body: "Alamat lengkap, nama, dan nomor HP penerima paspor." },
        ],
      },
      {
        title: "Alur pengurusan visa",
        items: [
          { title: "Kirim berkas & bayar", body: "Berkas lengkap kami cek dulu, lalu tagihan dibayar.", when: "Hari pertama" },
          { title: "Berkas masuk", body: "Kami ajukan ke kedutaan.", when: "Senin sampai Kamis" },
          { title: "Visa jadi", body: "Perkiraan kalau prosesnya lancar.", when: capital(studentVisaTime(business)) },
          { title: "Paspor dikirim", body: "Nomor resi kami kirim lewat WhatsApp.", when: "Setelah visa jadi" },
        ],
      },
    );
    notes.push(
      "Lama proses tergantung kelancaran di kedutaan. Kalau ada kendala, langsung kami kabari.",
    );
  } else {
    const { b } = o;
    const [from, to] = b.route.split("-");
    const back = b.tripType === "return";
    const flights = flightRows(b.segments);
    const way = `${airportCity(from)} ${back ? "pulang-pergi" : "ke"} ${to ? airportCity(to) : ""}`.trim();
    about.push("Tiket pesawat", way);
    if (travellers.length) billTo.push(`${travellers.length} penumpang`);
    const facts = [
      { label: "Penumpang", value: travellers.map((t) => t.name).join(", ") },
      { label: "Maskapai", value: [b.airline, back ? "pulang-pergi" : "sekali jalan"].filter(Boolean).join(", ") },
      { label: "Berangkat", value: flights.length || !b.departAt ? "" : fmtDepart(b) },
      { label: "Bagasi", value: b.baggage ?? "" },
    ].filter((f) => f.value);
    trip = { flights, facts };
    lines.push(
      line(
        `Tiket pesawat ${way}`,
        [
          b.segments.length
            ? `${b.airline ?? ""} ${b.segments.map((s) => s.flightNo).join(" + ")}`.trim()
            : b.airline,
          b.departAt && `berangkat ${fmtDepart(b)}`,
        ]
          .filter(Boolean)
          .join(", "),
        Math.max(1, travellers.length),
        b.sellPrice,
      ),
    );
    const extra = (balance.total ?? 0) - (b.sellPrice ?? 0);
    if (extra > 0) lines.push(line("Biaya perubahan tiket", "Reschedule atau ganti nama", 1, extra));
    notes.push(
      "Kode booking dikirim terpisah lewat WhatsApp, jangan dibagikan ke orang lain.",
      "Siapkan paspor yang masih berlaku minimal 6 bulan dari tanggal keberangkatan.",
      "Datang ke bandara paling lambat 3 jam sebelum keberangkatan. Jadwal bisa berubah sesuai kebijakan maskapai.",
    );
  }
  about.push(order.code);
  if (open) notes.push(`Kirim bukti transfer setelah membayar. Pembayaran dianggap lunas setelah dana kami terima.`);
  notes.push("Pembayaran yang sudah masuk tidak bisa direfund.");

  const meta = [
    { label: "No. invoice", value: `INV-${order.code}` },
    { label: "Tanggal", value: fmtDate(order.createdAt) },
  ];
  if (o.kind === "booking" && o.b.status === "hold" && open && o.b.timeLimitAt)
    meta.push({ label: "Batas bayar", value: fmtDateTime(o.b.timeLimitAt) });
  else
    meta.push({
      label: "Status",
      value: cancelled
        ? "Dibatalkan"
        : balance.total == null
          ? "Menunggu harga"
          : !open
            ? "Lunas"
            : balance.paid > 0
              ? "Dibayar sebagian"
              : "Belum dibayar",
    });

  const site = "temantiket.app";
  const signer = settings.invoiceSigner.trim();
  const bank = settings.bankAccounts
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const shown = cancelled || bill.amount === null ? null : open ? bill.amount : balance.paid;
  // The owner decides in Pengaturan whether customers see today's rate.
  const inRupiah =
    open && shown && balance.currency === "USD" && settings.invoiceRupiah ? Math.round(shown * settings.rates.USD) : null;
  // Full price in Rupiah too, so a deposit is never read as the whole price.
  const totalRupiah =
    open && balance.total && balance.currency === "USD" && settings.invoiceRupiah
      ? Math.round(balance.total * settings.rates.USD)
      : null;
  const isDeposit = open && bill.kind === "dp" && bill.amount != null && balance.total != null;
  const dueNote = isDeposit
    ? `Harga total ${money(balance.total)}${totalRupiah ? ` (${fmtMoney(totalRupiah, "IDR")})` : ""}. Bayar DP 50% ini dulu, sisanya ${money(round2((balance.due ?? 0) - (bill.amount ?? 0)))} dilunasi setelah OK to Board terbit.`
    : bill.note;
  const payNotes = [
    bank.length ? "Cantumkan nomor invoice saat transfer." : "Nomor rekening diberikan lewat WhatsApp resmi Temantiket.",
  ];
  if (balance.currency === "USD")
    payNotes.push(
      inRupiah
        ? "Transfer dalam Rupiah. Nominalnya mengikuti kurs hari invoice ini dibuka."
        : "Pembayaran dalam Rupiah. Tanyakan nominalnya lewat WhatsApp sebelum transfer.",
    );

  return {
    number: `INV-${order.code}`,
    code: order.code,
    meta,
    from: ["Temantiket", "Tiket & Perjalanan", `WA ${wa}`],
    billTo,
    order: about,
    trip,
    lines,
    totals: [
      { label: "Harga total", value: money(balance.total) },
      ...(totalRupiah ? [{ label: "Harga total dalam Rupiah", value: fmtMoney(totalRupiah, "IDR") }] : []),
      { label: "Sudah dibayar", value: money(balance.paid) },
      // The blue block asks for the deposit only, so say what is left in all.
      ...(open && balance.paid > 0 && bill.amount !== balance.due ? [{ label: "Sisa seluruhnya", value: money(balance.due) }] : []),
    ],
    due: {
      label: isDeposit ? `${bill.label}, bayar sekarang` : bill.label,
      value: shown === null ? null : money(shown),
      rupiah: inRupiah ? `${fmtMoney(inRupiah, "IDR")} (kurs ${fmtMoney(settings.rates.USD, "IDR")})` : null,
      words: terbilang(inRupiah ?? (balance.currency === "IDR" ? (shown ?? 0) : 0)) || null,
      note: dueNote,
    },
    open,
    paid: !cancelled && balance.total != null && !open,
    bank,
    holder: signer && bank.length && !/\ba\.?n\.?\s/i.test(settings.bankAccounts) ? signer : null,
    sign: signer
      ? {
          name: signer,
          lines: [...settings.invoiceSignerInfo.split("\n").map((l) => l.trim()).filter(Boolean), `WA ${wa}`],
          image: await getSignature(),
        }
      : null,
    payNotes,
    payments: payments.map((p) => ({
      label: `${kindLabel[p.kind]}, ${fmtDate(p.receivedAt)}`,
      value: fmtMoney(p.amount, p.currency),
    })),
    guides: cancelled ? [] : guides,
    notes: notes.filter(Boolean),
    contact: { site, wa, instagram: business.instagram || null },
    waHref: waLink(business.ownerWa, `Assalamualaikum Temantiket, saya mau tanya invoice ${order.code}.`),
    payHref: appUrl(`/bayar/${token}`),
    trackHref:
      o.kind === "booking" && !ticketTrackable(o.b.status) ? null : appUrl(`/lacak/${encodeURIComponent(order.code)}`),
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
