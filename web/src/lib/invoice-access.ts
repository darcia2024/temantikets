import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { hasOwnerSession, safeEqual } from "./auth";

/**
 * Invoices open with one shared password (Pengaturan, Invoice). The link itself is the real
 * secret: its token cannot be guessed. The password is for a link that ends up in other hands.
 */
const COOKIE = "tt_invoice";
const DAYS = 30;

/** Changing the password makes every earlier unlock worthless. */
export function unlockKey(token: string, password: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET belum diisi");
  return createHmac("sha256", secret).update(`invoice:${token}:${password}`).digest("base64url");
}

export async function canOpenInvoice(token: string, password: string): Promise<boolean> {
  if (!password || (await hasOwnerSession())) return true;
  const saved = (await cookies()).get(COOKIE)?.value;
  return !!saved && safeEqual(saved, unlockKey(token, password));
}

export async function rememberUnlock(token: string, password: string): Promise<void> {
  (await cookies()).set(COOKIE, unlockKey(token, password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: `/invoice/${token}`,
    maxAge: DAYS * 86400,
  });
}

const MAX_WRONG = 10;
const WINDOW_MS = 10 * 60_000;
const wrong = new Map<string, { n: number; until: number }>();

/** Slows down guessing. Counted per server, which is enough behind a link nobody can guess. */
export function tooManyTries(token: string, now = Date.now()): boolean {
  const w = wrong.get(token);
  return !!w && w.until > now && w.n >= MAX_WRONG;
}

export function countWrong(token: string, now = Date.now()): void {
  for (const [k, w] of wrong) if (w.until <= now) wrong.delete(k);
  const w = wrong.get(token);
  if (w) w.n += 1;
  else wrong.set(token, { n: 1, until: now + WINDOW_MS });
}

/** The link as it goes into a WhatsApp message, with the password under it. */
export const invoiceText = (url: string, password: string) => (password ? `${url}\nPassword: ${password}` : url);
