"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { str } from "@/lib/form";
import { pinProblem, requireMember, setMemberPin, signInWithPin } from "@/lib/member";

export type PinState = { error: string | null; at: number };

/** Sign in with member number (or WA) and PIN. */
export async function signInPin(_prev: PinState, formData: FormData): Promise<PinState> {
  const error = await signInWithPin(str(formData, "code") ?? "", str(formData, "pin") ?? "");
  if (error) return { error, at: Date.now() };
  redirect("/akun");
}

/** Set the first PIN, or change it. The customer types it twice. */
export async function savePin(_prev: PinState, formData: FormData): Promise<PinState> {
  const me = await requireMember();
  const pin = str(formData, "pin") ?? "";
  const again = str(formData, "pin2") ?? "";
  const problem = pinProblem(pin);
  if (problem) return { error: problem, at: Date.now() };
  if (pin !== again) return { error: "PIN kedua tidak sama. Ulangi dari awal.", at: Date.now() };
  await setMemberPin(me.id, pin);
  // The member layout shows the PIN screen until a PIN exists; draw it again.
  revalidatePath("/akun", "layout");
  redirect(me.pinHash ? "/akun?ok=pin_ganti" : "/akun?ok=pin_baru");
}
