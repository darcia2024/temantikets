"use server";

import { revalidatePath } from "next/cache";
import type { MandubStatus } from "@/db/schema";
import { fail, guard } from "@/lib/action";
import { isMandubToken } from "@/lib/auth";
import { str } from "@/lib/form";
import { setMandub } from "@/lib/mandub";
import { mandubStatusMeta } from "@/lib/status";

export async function setMandubStatus(
  token: string,
  voaId: number,
  formData: FormData,
) {
  if (!isMandubToken(token)) fail("Link tidak valid.");
  const back = `/mandub/${token}`;
  await guard(back, async () => {
    const to = str(formData, "to") as MandubStatus;
    const v = await setMandub(voaId, to, str(formData, "note") ?? undefined, "mandub");
    revalidatePath(back);
    return `${back}?ok=${encodeURIComponent(`${v.code}: ${mandubStatusMeta[to].label}`)}`;
  });
}
