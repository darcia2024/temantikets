"use server";

import { redirect } from "next/navigation";
import { safeEqual } from "@/lib/auth";
import { countWrong, rememberUnlock, tooManyTries } from "@/lib/invoice-access";
import { findPayOrder } from "@/lib/pay-link";
import { getSettings } from "@/lib/settings";

export async function unlockInvoice(token: string, formData: FormData) {
  if (!(await findPayOrder(token))) redirect("/");
  const back = `/invoice/${token}`;
  if (tooManyTries(token)) redirect(`${back}?salah=tunggu`);
  const { invoicePassword } = await getSettings();
  const typed = String(formData.get("password") ?? "").trim();
  if (!safeEqual(typed, invoicePassword)) {
    countWrong(token);
    redirect(`${back}?salah=1`);
  }
  await rememberUnlock(token, invoicePassword);
  redirect(back);
}
