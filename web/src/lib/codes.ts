import { randomBytes } from "node:crypto";
import { like, sql } from "drizzle-orm";
import { schema, type Db } from "@/db";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Order codes people can read out loud:
 *   TIKET-DES26-007   tiket pesawat, Desember 2026, order ke-7 bulan itu
 *   VOA-DES26-003     Visa Munakhabat Mesir
 *   REQ-DES26-012     request dari website
 * Older random codes (TT-2611-9JRU, VOA-2611-6L54, RQ-2611-4M53) stay valid.
 */
export type CodeKind = "TIKET" | "VOA" | "REQ";

const MONTHS = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MEI",
  "JUN",
  "JUL",
  "AGU",
  "SEP",
  "OKT",
  "NOV",
  "DES",
];

/** "TIKET-DES26": kind + month (Jakarta time) + 2-digit year. */
export function codePrefix(kind: CodeKind, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "2-digit",
    month: "numeric",
  }).formatToParts(now);
  const month = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const year = parts.find((p) => p.type === "year")?.value ?? "00";
  return `${kind}-${MONTHS[month - 1]}${year}`;
}

const table = {
  TIKET: schema.bookings,
  VOA: schema.voaOrders,
  REQ: schema.ticketRequests,
} as const;

/**
 * Next number for this month. Call inside the transaction that inserts the order:
 * the advisory lock makes two orders created at the same moment get different numbers.
 */
export async function nextCode(
  tx: Tx | Db,
  kind: CodeKind,
  now = new Date(),
): Promise<string> {
  const prefix = codePrefix(kind, now);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${prefix}))`);
  const t = table[kind];
  const rows = await tx
    .select({ code: t.code })
    .from(t)
    .where(like(t.code, `${prefix}-%`));
  const last = rows.reduce(
    // Sample-data codes end in "D" and are skipped (Number("901D") is NaN).
    (m, r) => Math.max(m, Number(r.code.slice(prefix.length + 1)) || 0),
    0,
  );
  return `${prefix}-${String(last + 1).padStart(3, "0")}`;
}

/** Codes customers may type in Lacak / receive on WhatsApp, old and new formats ("D" suffix = sample data). */
export const ORDER_CODE = {
  tiket: /^(TIKET-[A-Z]{3}\d{2}-\d{3,}D?|TT-\d{4}-[A-Z0-9]{4})$/,
  voa: /^(VOA-[A-Z]{3}\d{2}-\d{3,}D?|VOA-\d{4}-[A-Z0-9]{4})$/,
  request: /^(REQ-[A-Z]{3}\d{2}-\d{3,}D?|RQ-\d{4}-[A-Z0-9]{4})$/,
};

export const newToken = () => randomBytes(18).toString("base64url");
