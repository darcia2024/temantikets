import { randomBytes, randomInt } from "node:crypto";
import { like, sql } from "drizzle-orm";
import { schema, type Db } from "@/db";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Order codes people can read out loud:
 *   TIKET-DES26-007-K7PM   tiket pesawat, Desember 2026, order ke-7 bulan itu
 *   VOA-DES26-003-R4XA     Visa Munakhabat Mesir
 *   REQ-DES26-012          request dari website
 * The random ending keeps the public Lacak page from being browsed by counting up.
 * Requests have no public page, so they do without it.
 * Codes without the ending and older random codes (TT-2611-9JRU, VOA-2611-6L54,
 * RQ-2611-4M53) stay valid.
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

// No I, L, O, 0, 1: easy to mix up when typed over from a message.
const SUFFIX_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const SUFFIX_LENGTH = 4;

const randomSuffix = () =>
  Array.from(
    { length: SUFFIX_LENGTH },
    () => SUFFIX_ALPHABET[randomInt(SUFFIX_ALPHABET.length)],
  ).join("");

/** Running number of a code ("003" or "003-K7PM"). Sample-data codes end in "D" ("901D") and count as 0. */
const serialOf = (rest: string) =>
  Number(/^(\d+)(?:-[A-Z0-9]+)?$/.exec(rest)?.[1] ?? 0);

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
    (m, r) => Math.max(m, serialOf(r.code.slice(prefix.length + 1))),
    0,
  );
  const code = `${prefix}-${String(last + 1).padStart(3, "0")}`;
  return kind === "REQ" ? code : `${code}-${randomSuffix()}`;
}

/** Codes customers may type in Lacak / receive on WhatsApp, old and new formats ("D" suffix = sample data). */
export const ORDER_CODE = {
  tiket:
    /^(TIKET-[A-Z]{3}\d{2}-\d{3,}(?:D|-[A-Z0-9]{4})?|TT-\d{4}-[A-Z0-9]{4})$/,
  voa: /^(VOA-[A-Z]{3}\d{2}-\d{3,}(?:D|-[A-Z0-9]{4})?|VOA-\d{4}-[A-Z0-9]{4})$/,
  request: /^(REQ-[A-Z]{3}\d{2}-\d{3,}D?|RQ-\d{4}-[A-Z0-9]{4})$/,
};

/** Counting codes without a random ending ("VOA-DES26-003"): anyone can guess the next one. */
export const isGuessableCode = (code: string) =>
  /^[A-Z]+-[A-Z]{3}\d{2}-\d+D?$/.test(code);

export const newToken = () => randomBytes(18).toString("base64url");
