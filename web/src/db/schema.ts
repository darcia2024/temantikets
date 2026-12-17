import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const id = () =>
  bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity();
const fk = (name: string) => bigint(name, { mode: "number" });
const ts = (name: string) => timestamp(name, { withTimezone: true });
const money = (name: string) =>
  numeric(name, { precision: 14, scale: 2, mode: "number" });
const createdAt = () => ts("created_at").notNull().defaultNow();

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v)),
});

export const BOOKING_STATUS = [
  "penawaran",
  "hold",
  "dibayar",
  "issued",
  "berangkat",
  "selesai",
  "perubahan",
  "batal",
] as const;
export type BookingStatus = (typeof BOOKING_STATUS)[number];

export const VOA_STATUS = [
  "konfirmasi",
  "dokumen",
  "dp",
  "otb_terbit",
  "lunas",
  "dijemput",
  "selesai",
  "batal",
] as const;
export type VoaStatus = (typeof VOA_STATUS)[number];

/** VOA: "dp" = 50% first, the rest after OK to Board. "akhir" = we start without money, everything is paid at once after OK to Board. */
export const PAY_PLANS = ["dp", "akhir"] as const;
export type PayPlan = (typeof PAY_PLANS)[number];

// Visa Entry Student, processed in Jakarta (entry visa in the passport, before flying).
export const STUDENT_VISA_STATUS = [
  "konfirmasi",
  "berkas",
  "dibayar",
  "diproses",
  "visa_jadi",
  "dikirim",
  "selesai",
  "batal",
] as const;
export type StudentVisaStatus = (typeof STUDENT_VISA_STATUS)[number];

export const MANDUB_STATUS = [
  "belum",
  "menunggu_gate",
  "voa_beres",
  "keluar",
] as const;
export type MandubStatus = (typeof MANDUB_STATUS)[number];

export const CURRENCIES = ["IDR", "EGP", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

/** One flight of an itinerary. `depart`/`arrive` are local times at that airport, "YYYY-MM-DDTHH:mm". */
export type FlightSegment = {
  flightNo: string;
  airline?: string | null;
  from: string; // IATA, e.g. CGK
  to: string;
  depart: string;
  arrive: string;
};

export const AGENT_STATUS = ["menunggu", "aktif", "nonaktif"] as const;
export type AgentStatus = (typeof AGENT_STATUS)[number];

export const TRIP_TYPES = ["oneway", "return"] as const;
export type TripType = (typeof TRIP_TYPES)[number];

export const AGENT_LEDGER_KIND = [
  "komisi",
  "level",
  "batal",
  "cair",
  "koreksi",
  "jemput",
] as const;
export type AgentLedgerKind = (typeof AGENT_LEDGER_KIND)[number];

const inList = (col: string, values: readonly string[]) =>
  sql.raw(`${col} in (${values.map((v) => `'${v}'`).join(", ")})`);

export const customers = pgTable(
  "customers",
  {
    id: id(),
    name: text("name").notNull(),
    // WhatsApp number normalised to international digits, e.g. 6281234567890
    wa: text("wa").notNull(),
    waParent: text("wa_parent"),
    notes: text("notes"),
    source: text("source").notNull().default("manual"),
    // Member area (Fase 1). Code is created the first time it is needed.
    referralCode: text("referral_code"),
    referredById: fk("referred_by_id").references(
      (): AnyPgColumn => customers.id,
      { onDelete: "set null" },
    ),
    // Bumped to sign the customer out of every device.
    loginVersion: integer("login_version").notNull().default(0),
    // 6-digit PIN the customer sets on first sign-in (scrypt hash). Null = not set yet.
    pinHash: text("pin_hash"),
    // Wrong PINs since the last good one; 5 in a row lock the PIN for 15 minutes.
    pinFails: integer("pin_fails").notNull().default(0),
    pinLockedUntil: ts("pin_locked_until"),
    // Agent programme: null = not an agent. Customers they refer earn them a commission on every order.
    agentStatus: text("agent_status").$type<AgentStatus>(),
    // Where commission is paid out to, e.g. "BSI 123 a.n. Ahmad". Free text.
    agentBank: text("agent_bank"),
    agentSince: ts("agent_since"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("customers_wa_key").on(t.wa),
    uniqueIndex("customers_referral_code_key").on(t.referralCode),
    index("customers_referred_by_id_idx").on(t.referredById),
    index("customers_agent_status_idx").on(t.agentStatus),
    check(
      "customers_agent_status_check",
      sql`agent_status is null or ${inList("agent_status", AGENT_STATUS)}`,
    ),
  ],
);

// One-time login links sent to customers over WhatsApp. Only a hash is stored.
export const memberLogins = pgTable(
  "member_logins",
  {
    id: id(),
    customerId: fk("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("member_logins_token_hash_key").on(t.tokenHash),
    index("member_logins_customer_id_idx").on(t.customerId),
  ],
);

export const passengers = pgTable(
  "passengers",
  {
    id: id(),
    customerId: fk("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    fullName: text("full_name").notNull(),
    passportNo: text("passport_no"),
    birthDate: date("birth_date"),
    passportExpiry: date("passport_expiry"),
    isStudent: boolean("is_student").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("passengers_customer_id_idx").on(t.customerId)],
);

export const ticketRequests = pgTable(
  "ticket_requests",
  {
    id: id(),
    code: text("code").notNull(),
    customerId: fk("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    wa: text("wa").notNull(),
    route: text("route").notNull(),
    departDate: date("depart_date").notNull(),
    returnDate: date("return_date"),
    flexDays: integer("flex_days").notNull().default(0),
    pax: integer("pax").notNull().default(1),
    priority: text("priority").notNull().default("termurah"),
    wantsVoa: boolean("wants_voa").notNull().default(false),
    notes: text("notes"),
    // Referral code typed in or carried by a friend's link (/request?ref=CODE)
    referralCode: text("referral_code"),
    status: text("status").notNull().default("baru"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("ticket_requests_code_key").on(t.code),
    index("ticket_requests_customer_id_idx").on(t.customerId),
    index("ticket_requests_status_idx").on(t.status),
    check(
      "ticket_requests_status_check",
      inList("status", ["baru", "diproses", "selesai", "batal"]),
    ),
    check("ticket_requests_pax_check", sql`pax between 1 and 99`),
  ],
);

export const bookings = pgTable(
  "bookings",
  {
    id: id(),
    code: text("code").notNull(),
    customerId: fk("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    requestId: fk("request_id").references(() => ticketRequests.id, {
      onDelete: "set null",
    }),
    route: text("route").notNull(),
    // Sekali jalan or pulang-pergi: decides the agent commission.
    tripType: text("trip_type").$type<TripType>().notNull().default("oneway"),
    airline: text("airline"),
    pnr: text("pnr"),
    // Free-text label kept for older rows; supplierId drives the deposit ledger.
    supplier: text("supplier"),
    supplierId: fk("supplier_id").references(() => suppliers.id, {
      onDelete: "set null",
    }),
    departAt: ts("depart_at"),
    timeLimitAt: ts("time_limit_at"),
    status: text("status")
      .$type<BookingStatus>()
      .notNull()
      .default("penawaran"),
    currency: text("currency").$type<Currency>().notNull().default("IDR"),
    costPrice: money("cost_price"),
    sellPrice: money("sell_price"),
    ticketNumbers: text("ticket_numbers"),
    // Itinerary shown to the customer: one entry per flight, times in each airport's local time.
    segments: jsonb("segments").$type<FlightSegment[]>().notNull().default([]),
    baggage: text("baggage"),
    cancelReason: text("cancel_reason"),
    notes: text("notes"),
    // Public "pay this order" link (e.g. for parents). Created on first use.
    payToken: text("pay_token"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("bookings_code_key").on(t.code),
    uniqueIndex("bookings_pay_token_key").on(t.payToken),
    index("bookings_customer_id_idx").on(t.customerId),
    index("bookings_request_id_idx").on(t.requestId),
    index("bookings_supplier_id_idx").on(t.supplierId),
    index("bookings_status_time_limit_idx").on(t.status, t.timeLimitAt),
    check("bookings_status_check", inList("status", BOOKING_STATUS)),
    check("bookings_trip_type_check", inList("trip_type", TRIP_TYPES)),
    check("bookings_currency_check", inList("currency", CURRENCIES)),
  ],
);

export const bookingPassengers = pgTable(
  "booking_passengers",
  {
    bookingId: fk("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    passengerId: fk("passenger_id")
      .notNull()
      .references(() => passengers.id, { onDelete: "restrict" }),
  },
  (t) => [
    primaryKey({ columns: [t.bookingId, t.passengerId] }),
    index("booking_passengers_passenger_id_idx").on(t.passengerId),
  ],
);

export const voaOrders = pgTable(
  "voa_orders",
  {
    id: id(),
    code: text("code").notNull(),
    customerId: fk("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    bookingId: fk("booking_id").references(() => bookings.id, {
      onDelete: "set null",
    }),
    pax: integer("pax").notNull().default(1),
    rateUsd: money("rate_usd"),
    totalUsd: money("total_usd"),
    status: text("status").$type<VoaStatus>().notNull().default("konfirmasi"),
    payPlan: text("pay_plan").$type<PayPlan>().notNull().default("dp"),
    arrivalAt: ts("arrival_at"),
    airline: text("airline"),
    flightNo: text("flight_no"),
    // Flights from home to Cairo (shown in Lacak). When filled, arrivalAt and flightNo follow the last one.
    segments: jsonb("segments").$type<FlightSegment[]>().notNull().default([]),
    terminal: text("terminal"),
    docsPassport: boolean("docs_passport").notNull().default(false),
    docsTicket: boolean("docs_ticket").notNull().default(false),
    // When work on the OK to Board started: the deposit came in, or the owner started without one.
    dpAt: ts("dp_at"),
    otbIssuedAt: ts("otb_issued_at"),
    mandubStatus: text("mandub_status")
      .$type<MandubStatus>()
      .notNull()
      .default("belum"),
    mandubNote: text("mandub_note"),
    // Our own team picks the customer up in Cairo: null = not decided yet. The cost is kept as it was then.
    pickupTeam: boolean("pickup_team"),
    pickupFeeIdr: money("pickup_fee_idr"),
    pickupTransportIdr: money("pickup_transport_idr"),
    /** The agent who did the pickup: gets the team fee and pickup points. */
    pickupAgentId: fk("pickup_agent_id").references((): AnyPgColumn => customers.id, { onDelete: "set null" }),
    /** Cost per person for this order, when it differs from the default in Kas. Owner only. */
    costUsdPerPax: money("cost_usd_per_pax"),
    /** Who processes the OK to Board (a supplier of kind "partner"): the cost is owed to them. */
    partnerId: fk("partner_id").references((): AnyPgColumn => suppliers.id, { onDelete: "set null" }),
    cancelReason: text("cancel_reason"),
    notes: text("notes"),
    payToken: text("pay_token"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("voa_orders_code_key").on(t.code),
    uniqueIndex("voa_orders_pay_token_key").on(t.payToken),
    index("voa_orders_customer_id_idx").on(t.customerId),
    index("voa_orders_booking_id_idx").on(t.bookingId),
    index("voa_orders_arrival_at_idx").on(t.arrivalAt),
    index("voa_orders_partner_id_idx").on(t.partnerId),
    check("voa_orders_status_check", inList("status", VOA_STATUS)),
    check("voa_orders_pay_plan_check", inList("pay_plan", PAY_PLANS)),
    check(
      "voa_orders_mandub_status_check",
      inList("mandub_status", MANDUB_STATUS),
    ),
    check("voa_orders_pax_check", sql`pax between 1 and 200`),
  ],
);

export const voaPassengers = pgTable(
  "voa_passengers",
  {
    voaId: fk("voa_id")
      .notNull()
      .references(() => voaOrders.id, { onDelete: "cascade" }),
    passengerId: fk("passenger_id")
      .notNull()
      .references(() => passengers.id, { onDelete: "restrict" }),
  },
  (t) => [
    primaryKey({ columns: [t.voaId, t.passengerId] }),
    index("voa_passengers_passenger_id_idx").on(t.passengerId),
  ],
);

// One applicant per order: each student has their own papers, passport and shipment.
export const studentVisas = pgTable(
  "student_visas",
  {
    id: id(),
    code: text("code").notNull(),
    customerId: fk("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    // The student. Passport data and photo live on the saved passenger.
    passengerId: fk("passenger_id")
      .notNull()
      .references(() => passengers.id, { onDelete: "restrict" }),
    status: text("status")
      .$type<StudentVisaStatus>()
      .notNull()
      .default("konfirmasi"),
    priceIdr: money("price_idr").notNull(),
    /** What the visa costs us (embassy fee, agent, courier). Owner only. */
    costIdr: money("cost_idr"),
    // Papers we checked: passport, legalised tadaruj dirasi, passport-size photo.
    docsPassport: boolean("docs_passport").notNull().default(false),
    docsTadaruj: boolean("docs_tadaruj").notNull().default(false),
    docsPhoto: boolean("docs_photo").notNull().default(false),
    // Set while something blocks the visa. The text is for the owner; Lacak only says there is a problem.
    issue: text("issue"),
    campus: text("campus"),
    recipientName: text("recipient_name"),
    recipientWa: text("recipient_wa"),
    shippingAddress: text("shipping_address"),
    courier: text("courier"),
    trackingNo: text("tracking_no"),
    paidAt: ts("paid_at"),
    submittedAt: ts("submitted_at"),
    visaIssuedAt: ts("visa_issued_at"),
    shippedAt: ts("shipped_at"),
    cancelReason: text("cancel_reason"),
    notes: text("notes"),
    payToken: text("pay_token"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("student_visas_code_key").on(t.code),
    uniqueIndex("student_visas_pay_token_key").on(t.payToken),
    index("student_visas_customer_id_idx").on(t.customerId),
    index("student_visas_passenger_id_idx").on(t.passengerId),
    index("student_visas_status_idx").on(t.status),
    check("student_visas_status_check", inList("status", STUDENT_VISA_STATUS)),
    check("student_visas_price_check", sql`price_idr > 0`),
  ],
);

export const FILE_KINDS = [
  "tiket",
  "otb",
  "bukti",
  "boarding",
  "paspor",
  "tadaruj",
  "pasfoto",
  "dokumen",
  "lainnya",
  "poster",
] as const;
export type FileKind = (typeof FILE_KINDS)[number];

// Files are stored in the database for Fase 0 (small PDFs/photos). Move to
// object storage (e.g. Vercel Blob) once volume grows; the `files` API stays the same.
export const files = pgTable(
  "files",
  {
    id: id(),
    kind: text("kind").notNull(),
    bookingId: fk("booking_id").references(() => bookings.id, {
      onDelete: "cascade",
    }),
    voaId: fk("voa_id").references(() => voaOrders.id, { onDelete: "cascade" }),
    studentVisaId: fk("student_visa_id").references(() => studentVisas.id, {
      onDelete: "cascade",
    }),
    // Passport photos belong to a saved passenger.
    passengerId: fk("passenger_id").references(() => passengers.id, {
      onDelete: "cascade",
    }),
    // "owner", "member" (customer area) or "link" (public pay link)
    uploadedBy: text("uploaded_by").notNull().default("owner"),
    filename: text("filename").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    // random token so a file can be shared by link (e.g. to WhatsApp)
    shareToken: text("share_token").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("files_share_token_key").on(t.shareToken),
    index("files_booking_id_idx").on(t.bookingId),
    index("files_voa_id_idx").on(t.voaId),
    index("files_student_visa_id_idx").on(t.studentVisaId),
    index("files_passenger_id_idx").on(t.passengerId),
    check("files_kind_check", inList("kind", FILE_KINDS)),
    check("files_size_check", sql`size <= 10485760`),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    bookingId: fk("booking_id").references(() => bookings.id, {
      onDelete: "restrict",
    }),
    voaId: fk("voa_id").references(() => voaOrders.id, {
      onDelete: "restrict",
    }),
    studentVisaId: fk("student_visa_id").references(() => studentVisas.id, {
      onDelete: "restrict",
    }),
    kind: text("kind").notNull().default("penuh"),
    method: text("method").notNull(),
    currency: text("currency").$type<Currency>().notNull(),
    amount: money("amount").notNull(),
    receivedBy: text("received_by").notNull().default("owner"),
    receivedAt: ts("received_at").notNull().defaultNow(),
    depositedAt: ts("deposited_at"),
    receiptToken: text("receipt_token").notNull(),
    // Exchange rates of the day the money came in, so later rate changes do not move old balances.
    rates: jsonb("rates").$type<{ USD: number; EGP: number }>(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("payments_receipt_token_key").on(t.receiptToken),
    index("payments_booking_id_idx").on(t.bookingId),
    index("payments_voa_id_idx").on(t.voaId),
    index("payments_student_visa_id_idx").on(t.studentVisaId),
    check(
      "payments_target_check",
      sql`num_nonnulls(booking_id, voa_id, student_visa_id) = 1`,
    ),
    check(
      "payments_kind_check",
      inList("kind", ["dp", "pelunasan", "penuh", "refund"]),
    ),
    check(
      "payments_method_check",
      // "poin": loyalty points redeemed against an order; settles it but is not money.
      inList("method", ["transfer", "tunai", "gateway", "poin"]),
    ),
    check("payments_currency_check", inList("currency", CURRENCIES)),
    check("payments_amount_check", sql`amount > 0`),
  ],
);

export const PROOF_STATUS = ["menunggu", "diterima", "ditolak"] as const;

// Transfer receipts uploaded by customers (member area or pay link), verified by the owner.
export const paymentProofs = pgTable(
  "payment_proofs",
  {
    id: id(),
    bookingId: fk("booking_id").references(() => bookings.id, {
      onDelete: "cascade",
    }),
    voaId: fk("voa_id").references(() => voaOrders.id, { onDelete: "cascade" }),
    studentVisaId: fk("student_visa_id").references(() => studentVisas.id, {
      onDelete: "cascade",
    }),
    fileId: fk("file_id")
      .notNull()
      .references(() => files.id, { onDelete: "cascade" }),
    currency: text("currency").$type<Currency>().notNull().default("IDR"),
    amount: money("amount").notNull(),
    payerName: text("payer_name"),
    note: text("note"),
    source: text("source").notNull(),
    status: text("status").notNull().default("menunggu"),
    paymentId: fk("payment_id").references(() => payments.id, {
      onDelete: "set null",
    }),
    rejectReason: text("reject_reason"),
    reviewedAt: ts("reviewed_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("payment_proofs_booking_id_idx").on(t.bookingId),
    index("payment_proofs_voa_id_idx").on(t.voaId),
    index("payment_proofs_student_visa_id_idx").on(t.studentVisaId),
    index("payment_proofs_file_id_idx").on(t.fileId),
    index("payment_proofs_payment_id_idx").on(t.paymentId),
    index("payment_proofs_status_idx").on(t.status),
    check(
      "payment_proofs_target_check",
      sql`num_nonnulls(booking_id, voa_id, student_visa_id) = 1`,
    ),
    check("payment_proofs_status_check", inList("status", PROOF_STATUS)),
    check("payment_proofs_source_check", inList("source", ["member", "link"])),
    check("payment_proofs_currency_check", inList("currency", CURRENCIES)),
    check("payment_proofs_amount_check", sql`amount > 0`),
  ],
);

export const POINT_KIND = [
  "belanja",
  "referral",
  "tukar",
  "koreksi",
  "batal",
  "misi",
  "main",
] as const;
export type PointKind = (typeof POINT_KIND)[number];

// Missions for agents (e.g. "Bawa 3 customer baru bulan ini"). The owner awards the points with one tap.
export const agentMissions = pgTable(
  "agent_missions",
  {
    id: id(),
    title: text("title").notNull(),
    description: text("description"),
    points: integer("points").notNull(),
    active: boolean("active").notNull().default(true),
    endsOn: date("ends_on"),
    createdAt: createdAt(),
  },
  (t) => [
    index("agent_missions_active_idx").on(t.active),
    check("agent_missions_points_check", sql`points > 0`),
  ],
);

// Loyalty points. Signed: positive earns, negative spends or reverses.
export const pointLedger = pgTable(
  "point_ledger",
  {
    id: id(),
    customerId: fk("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    kind: text("kind").$type<PointKind>().notNull(),
    points: integer("points").notNull(),
    bookingId: fk("booking_id").references(() => bookings.id, {
      onDelete: "set null",
    }),
    voaId: fk("voa_id").references(() => voaOrders.id, {
      onDelete: "set null",
    }),
    // For referral bonuses: the friend who was referred.
    refereeId: fk("referee_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    // For mission rewards: which mission was completed.
    missionId: fk("mission_id").references(() => agentMissions.id, {
      onDelete: "set null",
    }),
    // For games: the Jakarta day the points were won. One row per customer per day.
    playDay: date("play_day"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("point_ledger_customer_id_idx").on(t.customerId),
    index("point_ledger_booking_id_idx").on(t.bookingId),
    index("point_ledger_voa_id_idx").on(t.voaId),
    index("point_ledger_referee_id_idx").on(t.refereeId),
    // Each order earns (or is reversed) once; each friend pays a referral bonus once.
    uniqueIndex("point_ledger_booking_kind_key")
      .on(t.bookingId, t.kind)
      .where(sql`booking_id is not null and kind in ('belanja', 'batal')`),
    uniqueIndex("point_ledger_voa_kind_key")
      .on(t.voaId, t.kind)
      .where(sql`voa_id is not null and kind in ('belanja', 'batal')`),
    uniqueIndex("point_ledger_referee_key")
      .on(t.refereeId)
      .where(sql`kind = 'referral'`),
    // Each mission pays an agent once.
    uniqueIndex("point_ledger_mission_key")
      .on(t.missionId, t.customerId)
      .where(sql`kind = 'misi'`),
    uniqueIndex("point_ledger_play_day_key")
      .on(t.customerId, t.playDay)
      .where(sql`kind = 'main'`),
    index("point_ledger_mission_id_idx").on(t.missionId),
    check("point_ledger_kind_check", inList("kind", POINT_KIND)),
    check("point_ledger_points_check", sql`points <> 0`),
  ],
);

// Agent commissions (positive) and payouts/reversals (negative), per currency.
export const agentLedger = pgTable(
  "agent_ledger",
  {
    id: id(),
    agentId: fk("agent_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    kind: text("kind").$type<AgentLedgerKind>().notNull(),
    currency: text("currency").$type<Currency>().notNull(),
    amount: money("amount").notNull(),
    bookingId: fk("booking_id").references(() => bookings.id, {
      onDelete: "set null",
    }),
    voaId: fk("voa_id").references(() => voaOrders.id, {
      onDelete: "set null",
    }),
    note: text("note"),
    /** For kind "level": the level whose bonus this is. */
    level: integer("level"),
    createdAt: createdAt(),
  },
  (t) => [
    index("agent_ledger_agent_id_idx").on(t.agentId),
    // Each level pays its bonus once.
    uniqueIndex("agent_ledger_level_key")
      .on(t.agentId, t.level)
      .where(sql`kind = 'level'`),
    index("agent_ledger_booking_id_idx").on(t.bookingId),
    index("agent_ledger_voa_id_idx").on(t.voaId),
    // Each order pays (or is reversed) once.
    uniqueIndex("agent_ledger_booking_kind_key")
      .on(t.bookingId, t.kind)
      .where(sql`booking_id is not null and kind in ('komisi', 'batal')`),
    uniqueIndex("agent_ledger_voa_kind_key")
      .on(t.voaId, t.kind)
      .where(sql`voa_id is not null and kind in ('komisi', 'batal', 'jemput')`),
    check("agent_ledger_kind_check", inList("kind", AGENT_LEDGER_KIND)),
    check("agent_ledger_currency_check", inList("currency", ["IDR", "USD"])),
    check("agent_ledger_amount_check", sql`amount <> 0`),
  ],
);

/** Daily poster missions: an agent ticks a service once a day after sharing its poster. */
export const AGENT_MISSION_SERVICES = ["tiket", "voa", "student"] as const;
export type AgentMissionService = (typeof AGENT_MISSION_SERVICES)[number];
/** Where level points come from: the daily missions, plus airport pickups recorded by the owner. */
export const AGENT_POINT_SOURCES = [...AGENT_MISSION_SERVICES, "jemput"] as const;
export type AgentPointSource = (typeof AGENT_POINT_SOURCES)[number];

export const agentMissionChecks = pgTable(
  "agent_mission_checks",
  {
    id: id(),
    agentId: fk("agent_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    service: text("service").$type<AgentPointSource>().notNull(),
    /** For pickups: the VOA order picked up, when recorded from the order. */
    voaId: fk("voa_id").references(() => voaOrders.id, { onDelete: "set null" }),
    /** For pickups recorded by hand: the fee paid with it, so both go when one is deleted. */
    ledgerId: fk("ledger_id").references(() => agentLedger.id, { onDelete: "cascade" }),
    /** Jakarta date, YYYY-MM-DD */
    day: date("day").notNull(),
    points: integer("points").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    // A mission counts once a day; pickups can repeat.
    uniqueIndex("agent_mission_checks_key")
      .on(t.agentId, t.service, t.day)
      .where(sql`service <> 'jemput'`),
    uniqueIndex("agent_mission_checks_voa_key").on(t.voaId).where(sql`voa_id is not null`),
    index("agent_mission_checks_day_idx").on(t.day),
    check("agent_mission_checks_service_check", inList("service", AGENT_POINT_SOURCES)),
    check("agent_mission_checks_points_check", sql`points > 0`),
  ],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: id(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("push_subscriptions_endpoint_key").on(t.endpoint)],
);

/** "partner" = who processes our VOA OK to Board; the balance goes negative as we owe them. */
export const SUPPLIER_KINDS = ["konsolidator", "agen", "maskapai", "partner", "lainnya"] as const;

export const suppliers = pgTable(
  "suppliers",
  {
    id: id(),
    name: text("name").notNull(),
    kind: text("kind").notNull().default("konsolidator"),
    currency: text("currency").$type<Currency>().notNull().default("IDR"),
    // Warn on the dashboard when the deposit drops below this.
    lowBalance: money("low_balance"),
    active: boolean("active").notNull().default(true),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("suppliers_name_key").on(t.name),
    check(
      "suppliers_kind_check",
      inList("kind", SUPPLIER_KINDS),
    ),
    check("suppliers_currency_check", inList("currency", CURRENCIES)),
  ],
);

export const SUPPLIER_ENTRY = ["topup", "potong", "refund", "koreksi"] as const;

// Deposit movements. amount is signed: positive raises the balance.
export const supplierLedger = pgTable(
  "supplier_ledger",
  {
    id: id(),
    supplierId: fk("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "restrict" }),
    bookingId: fk("booking_id").references(() => bookings.id, {
      onDelete: "set null",
    }),
    /** For a VOA partner: the order this charge is for. */
    voaId: fk("voa_id").references(() => voaOrders.id, { onDelete: "set null" }),
    kind: text("kind").notNull(),
    amount: money("amount").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("supplier_ledger_supplier_id_idx").on(t.supplierId),
    index("supplier_ledger_booking_id_idx").on(t.bookingId),
    index("supplier_ledger_voa_id_idx").on(t.voaId),
    uniqueIndex("supplier_ledger_voa_charge_key")
      .on(t.voaId)
      .where(sql`kind = 'potong' and voa_id is not null`),
    // A booking is charged against the deposit at most once.
    uniqueIndex("supplier_ledger_booking_charge_key")
      .on(t.bookingId)
      .where(sql`kind = 'potong'`),
    check("supplier_ledger_kind_check", inList("kind", SUPPLIER_ENTRY)),
    check("supplier_ledger_amount_check", sql`amount <> 0`),
  ],
);

export const CHANGE_KIND = [
  "reschedule",
  "refund",
  "ganti_nama",
  "lainnya",
] as const;
export const CHANGE_STATUS = [
  "diajukan",
  "diproses",
  "selesai",
  "batal",
] as const;

export const bookingChanges = pgTable(
  "booking_changes",
  {
    id: id(),
    bookingId: fk("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    status: text("status").notNull().default("diajukan"),
    oldDepartAt: ts("old_depart_at"),
    newDepartAt: ts("new_depart_at"),
    currency: text("currency").$type<Currency>().notNull().default("IDR"),
    // What the airline/supplier charges us
    airlineFee: money("airline_fee"),
    // Temantiket service fee charged to the customer
    serviceFee: money("service_fee"),
    // Amount returned to the customer (refunds)
    refundAmount: money("refund_amount"),
    reason: text("reason"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("booking_changes_booking_id_idx").on(t.bookingId),
    check("booking_changes_kind_check", inList("kind", CHANGE_KIND)),
    check("booking_changes_status_check", inList("status", CHANGE_STATUS)),
    check("booking_changes_currency_check", inList("currency", CURRENCIES)),
  ],
);

export const UPDATE_AUTHOR = ["owner", "agent"] as const;
export type UpdateAuthor = (typeof UPDATE_AUTHOR)[number];

// Order tracking timeline: progress notes from the owner or the customer's agent,
// optionally with a photo and a light status step. Public ones show in Lacak and the customer's account.
export const orderUpdates = pgTable(
  "order_updates",
  {
    id: id(),
    bookingId: fk("booking_id").references(() => bookings.id, {
      onDelete: "cascade",
    }),
    voaId: fk("voa_id").references(() => voaOrders.id, { onDelete: "cascade" }),
    studentVisaId: fk("student_visa_id").references(() => studentVisas.id, {
      onDelete: "cascade",
    }),
    authorType: text("author_type").$type<UpdateAuthor>().notNull(),
    // The agent who wrote it (null for the owner).
    agentId: fk("agent_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    message: text("message").notNull(),
    fileId: fk("file_id").references(() => files.id, { onDelete: "set null" }),
    // Set when the update also moved the order on, e.g. "konfirmasi" -> "dokumen".
    statusFrom: text("status_from"),
    statusTo: text("status_to"),
    isPublic: boolean("is_public").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    index("order_updates_booking_id_idx").on(t.bookingId, t.createdAt),
    index("order_updates_voa_id_idx").on(t.voaId, t.createdAt),
    index("order_updates_student_visa_id_idx").on(t.studentVisaId, t.createdAt),
    index("order_updates_agent_id_idx").on(t.agentId),
    index("order_updates_file_id_idx").on(t.fileId),
    check("order_updates_author_check", inList("author_type", UPDATE_AUTHOR)),
    // Exactly one order.
    check(
      "order_updates_one_order_check",
      sql`num_nonnulls(booking_id, voa_id, student_visa_id) = 1`,
    ),
    check(
      "order_updates_message_check",
      sql`length(message) between 1 and 1000`,
    ),
  ],
);

export const DEBT_DIRECTION = ["piutang", "hutang"] as const;
/** "piutang": someone owes the owner. "hutang": the owner owes someone. */
export type DebtDirection = (typeof DEBT_DIRECTION)[number];

// Loans outside the order book (an unpaid order is already counted there). Owner pages only.
export const debts = pgTable(
  "debts",
  {
    id: id(),
    direction: text("direction").$type<DebtDirection>().notNull(),
    person: text("person").notNull(),
    wa: text("wa"),
    currency: text("currency").$type<Currency>().notNull().default("IDR"),
    amount: money("amount").notNull(),
    startedOn: date("started_on").notNull(),
    dueOn: date("due_on"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("debts_due_on_idx").on(t.dueOn),
    check("debts_direction_check", inList("direction", DEBT_DIRECTION)),
    check("debts_currency_check", inList("currency", CURRENCIES)),
    check("debts_amount_check", sql`amount > 0`),
  ],
);

// Instalments, in the currency of the debt.
export const debtPayments = pgTable(
  "debt_payments",
  {
    id: id(),
    debtId: fk("debt_id")
      .notNull()
      .references(() => debts.id, { onDelete: "cascade" }),
    amount: money("amount").notNull(),
    paidOn: date("paid_on").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("debt_payments_debt_id_idx").on(t.debtId),
    check("debt_payments_amount_check", sql`amount > 0`),
  ],
);

export const EXPENSE_CATEGORY = [
  "iklan",
  "internet",
  "transport",
  "gaji",
  "admin_bank",
  "kantor",
  "lainnya",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORY)[number];

// Running costs of the business, next to the cost of each order. Owner pages only.
export const expenses = pgTable(
  "expenses",
  {
    id: id(),
    category: text("category").$type<ExpenseCategory>().notNull(),
    currency: text("currency").$type<Currency>().notNull().default("IDR"),
    amount: money("amount").notNull(),
    spentOn: date("spent_on").notNull(),
    // Rates of the day it was written down, so later rate changes do not move old months.
    rates: jsonb("rates").$type<{ USD: number; EGP: number }>(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("expenses_spent_on_idx").on(t.spentOn),
    check("expenses_category_check", inList("category", EXPENSE_CATEGORY)),
    check("expenses_currency_check", inList("currency", CURRENCIES)),
    check("expenses_amount_check", sql`amount > 0`),
  ],
);

export const GAMES = [
  "absen",
  "kuis",
  "kata",
  "kosakata",
  "memori",
  "terbang",
  "koper",
] as const;
export type GameId = (typeof GAMES)[number];

// What a customer played on a Jakarta day: one row per game, with the best score.
export const gamePlays = pgTable(
  "game_plays",
  {
    id: id(),
    customerId: fk("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    game: text("game").$type<GameId>().notNull(),
    playedOn: date("played_on").notNull(),
    best: integer("best").notNull().default(0),
    plays: integer("plays").notNull().default(0),
    points: integer("points").notNull().default(0),
    // The guesses or answers of a daily game, checked on the server.
    state: jsonb("state").$type<string[]>(),
    createdAt: createdAt(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("game_plays_day_key").on(t.customerId, t.game, t.playedOn),
    // The weekly board reads one game over a few days.
    index("game_plays_board_idx").on(t.game, t.playedOn),
    check("game_plays_game_check", inList("game", GAMES)),
    check("game_plays_numbers_check", sql`best >= 0 and plays >= 0 and points >= 0`),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    actor: text("actor").notNull(),
    entity: text("entity").notNull(),
    entityId: bigint("entity_id", { mode: "number" }),
    action: text("action").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_log_entity_idx").on(t.entity, t.entityId),
    index("audit_log_created_at_idx").on(t.createdAt),
  ],
);

// Dedupe for reminders so a cron run never sends the same alert twice.
export const sentAlerts = pgTable("sent_alerts", {
  key: text("key").primaryKey(),
  createdAt: createdAt(),
});

// Member card prizes handed over, one row per prize per card. The prize text is kept as it was given.
export const cardClaims = pgTable(
  "card_claims",
  {
    id: id(),
    customerId: fk("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    card: integer("card").notNull(),
    stamps: integer("stamps").notNull(),
    prize: text("prize").notNull(),
    givenOn: date("given_on").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("card_claims_prize_key").on(t.customerId, t.card, t.stamps),
    check("card_claims_numbers_check", sql`card >= 1 and stamps between 1 and 16`),
  ],
);