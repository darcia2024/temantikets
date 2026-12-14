import type {
  BookingStatus,
  MandubStatus,
  PayPlan,
  StudentVisaStatus,
  VoaStatus,
} from "@/db/schema";

type Meta = { label: string; tone: Tone };
export type Tone = "gray" | "blue" | "amber" | "green" | "red" | "violet";

export const bookingStatusMeta: Record<BookingStatus, Meta> = {
  penawaran: { label: "Penawaran", tone: "gray" },
  hold: { label: "HOLD", tone: "amber" },
  dibayar: { label: "Dibayar", tone: "blue" },
  issued: { label: "Issued", tone: "green" },
  berangkat: { label: "Berangkat", tone: "violet" },
  selesai: { label: "Selesai", tone: "gray" },
  perubahan: { label: "Perubahan", tone: "violet" },
  batal: { label: "Batal", tone: "red" },
};

// Allowed next statuses, mirrors the flow in the PRD.
export const bookingNext: Record<BookingStatus, BookingStatus[]> = {
  penawaran: ["hold", "batal"],
  hold: ["dibayar", "penawaran", "batal"],
  dibayar: ["issued", "batal"],
  // Reschedule/refund go through the "Reschedule / refund" section, which records fees.
  issued: ["berangkat"],
  berangkat: ["selesai"],
  selesai: [],
  perubahan: ["issued", "batal"],
  batal: [],
};

export const voaStatusMeta: Record<VoaStatus, Meta & { public: string }> = {
  konfirmasi: {
    label: "Konfirmasi",
    tone: "gray",
    public: "Order dikonfirmasi",
  },
  dokumen: {
    label: "Dokumen lengkap",
    tone: "blue",
    public: "Dokumen diterima",
  },
  dp: {
    label: "DP masuk",
    tone: "amber",
    public: "DP diterima, OK to Board diproses",
  },
  otb_terbit: {
    label: "OTB terbit",
    tone: "blue",
    public: "OK to Board terbit",
  },
  lunas: { label: "Lunas", tone: "green", public: "Lunas, siap berangkat" },
  dijemput: {
    label: "Dijemput",
    tone: "violet",
    public: "Dijemput Mandub di Bandara Kairo",
  },
  selesai: {
    label: "Selesai",
    tone: "gray",
    public: "Selesai, selamat datang di Kairo",
  },
  batal: { label: "Batal", tone: "red", public: "Order dibatalkan" },
};

type VoaStage = { status: VoaStatus; payPlan: PayPlan };

/** Status names of one VOA order. Without a deposit the "dp" step simply means "in progress". */
export const voaMeta = (v: VoaStage): Meta & { public: string } =>
  v.status === "dp" && v.payPlan === "akhir"
    ? { label: "Diproses", tone: "amber", public: "OK to Board diproses" }
    : voaStatusMeta[v.status];

/** Going back to a deposit only makes sense before the work has started. */
export const canChangePayPlan = (v: VoaStage, to: PayPlan) =>
  v.payPlan !== to &&
  (to === "akhir"
    ? ["konfirmasi", "dokumen", "dp", "otb_terbit"]
    : ["konfirmasi", "dokumen"]
  ).includes(v.status);

export const PAY_PLAN_LABEL: Record<PayPlan, string> = {
  dp: "DP 50% dulu, sisanya setelah OTB terbit",
  akhir: "Diproses dulu, bayar sekaligus setelah OTB terbit",
};

export const voaNext: Record<VoaStatus, VoaStatus[]> = {
  konfirmasi: ["dokumen", "batal"],
  dokumen: ["dp", "batal"],
  dp: ["otb_terbit", "batal"],
  otb_terbit: ["lunas", "batal"],
  lunas: ["dijemput"],
  dijemput: ["selesai"],
  selesai: [],
  batal: [],
};

export const VOA_PUBLIC_STEPS: VoaStatus[] = [
  "konfirmasi",
  "dokumen",
  "dp",
  "otb_terbit",
  "lunas",
  "dijemput",
  "selesai",
];

export const studentVisaStatusMeta: Record<
  StudentVisaStatus,
  Meta & { public: string }
> = {
  konfirmasi: {
    label: "Cek berkas",
    tone: "gray",
    public: "Order dicatat, berkas dicek",
  },
  berkas: {
    label: "Berkas lengkap",
    tone: "blue",
    public: "Berkas lengkap",
  },
  dibayar: {
    label: "Sudah dibayar",
    tone: "amber",
    public: "Pembayaran diterima",
  },
  diproses: {
    label: "Diproses",
    tone: "violet",
    public: "Visa diproses di Jakarta",
  },
  visa_jadi: { label: "Visa jadi", tone: "green", public: "Visa sudah jadi" },
  dikirim: {
    label: "Paspor dikirim",
    tone: "blue",
    public: "Paspor dikirim ke alamatmu",
  },
  selesai: { label: "Selesai", tone: "gray", public: "Paspor sudah diterima" },
  batal: { label: "Batal", tone: "red", public: "Order dibatalkan" },
};

export const studentVisaNext: Record<StudentVisaStatus, StudentVisaStatus[]> = {
  konfirmasi: ["berkas", "batal"],
  berkas: ["dibayar", "batal"],
  dibayar: ["diproses", "batal"],
  diproses: ["visa_jadi", "batal"],
  visa_jadi: ["dikirim"],
  dikirim: ["selesai"],
  selesai: [],
  batal: [],
};

export const STUDENT_VISA_STEPS: StudentVisaStatus[] = [
  "konfirmasi",
  "berkas",
  "dibayar",
  "diproses",
  "visa_jadi",
  "dikirim",
  "selesai",
];

/** What the owner does next at each step. */
export const bookingTodo: Partial<Record<BookingStatus, string>> = {
  penawaran: "Tunggu jawaban customer",
  hold: "Tagih sebelum batas waktu",
  dibayar: "Issue tiketnya",
  issued: "Kirim e-ticket, ingatkan H-1",
  perubahan: "Selesaikan perubahannya",
  berangkat: "Tutup kalau sudah sampai",
};
const voaTodo: Partial<Record<VoaStatus, string>> = {
  konfirmasi: "Minta paspor + tiket PP",
  dokumen: "Tagih DP 50%",
  dp: "Proses OK to Board",
  otb_terbit: "Kirim OTB, tagih pelunasan",
  lunas: "Siapkan Mandub",
  dijemput: "Tutup kalau sudah beres",
};
const VOA_TODO_AKHIR: Partial<Record<VoaStatus, string>> = {
  dokumen: "Mulai proses OK to Board",
  otb_terbit: "Kirim OTB, tagih semuanya",
};
export const voaTodoOf = (v: VoaStage) =>
  (v.payPlan === "akhir" && VOA_TODO_AKHIR[v.status]) || voaTodo[v.status];
export const studentTodo: Partial<Record<StudentVisaStatus, string>> = {
  konfirmasi: "Cek berkas",
  berkas: "Tagih pembayaran",
  dibayar: "Masukkan berkas",
  diproses: "Tunggu visa jadi",
  visa_jadi: "Kirim paspor",
  dikirim: "Pastikan paspor sampai",
};
export const BOOKING_STEPS: BookingStatus[] = [
  "penawaran",
  "hold",
  "dibayar",
  "issued",
  "berangkat",
  "selesai",
];

export const mandubStatusMeta: Record<MandubStatus, Meta> = {
  belum: { label: "Belum tiba", tone: "gray" },
  menunggu_gate: { label: "Menunggu di gate", tone: "amber" },
  voa_beres: { label: "VOA beres", tone: "blue" },
  keluar: { label: "Keluar bandara", tone: "green" },
};

export const ROUTES = ["CGK-CAI", "CAI-CGK"] as const;
/** Examples for suggestions and logos, never an eligibility allowlist. */
export const VOA_AIRLINES = ["Etihad", "Emirates", "EgyptAir", "flyadeal", "Saudia", "Qatar Airways", "Turkish Airlines", "Oman Air"];
export const VOA_AIRLINES_TEXT = "semua maskapai";
/** Airline logos by IATA code, served by the pics.avs.io airline-logo service (240x80 PNG). */
const VOA_IATA: Record<string, string> = {
  Etihad: "EY",
  Emirates: "EK",
  EgyptAir: "MS",
  flyadeal: "F3",
  Saudia: "SV",
  "Qatar Airways": "QR",
  "Turkish Airlines": "TK",
  "Oman Air": "WY",
};
export const airlineLogo = (name: string) =>
  `https://pics.avs.io/240/80/${VOA_IATA[name]}.png`;
export const isVoaAirline = (a: string | null | undefined) =>
  typeof a === "string" && a.trim().length > 0;

export const AIRLINES = [
  "Saudia",
  "Emirates",
  "Qatar Airways",
  "Etihad",
  "Turkish Airlines",
  "EgyptAir",
  "Oman Air",
  "flyadeal",
  "Lainnya",
];
