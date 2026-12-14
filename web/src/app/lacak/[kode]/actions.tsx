"use server";

import type { ReactNode } from "react";
import { ItineraryCard } from "@/components/itinerary-card";
import { flightsToCairo } from "@/lib/itinerary";
import { unlockLacak } from "@/lib/lacak-detail";
import { fmtDate } from "@/lib/time";

export type UnlockState = { error?: string; detail?: ReactNode };

export async function unlockDetail(
  code: string,
  _prev: UnlockState,
  formData: FormData,
): Promise<UnlockState> {
  const order = await unlockLacak(
    code,
    String(formData.get("passportNo") ?? ""),
    String(formData.get("birthDate") ?? ""),
  );
  if (!order)
    return {
      error:
        "Nomor paspor dan tanggal lahir tidak cocok dengan penumpang order ini.",
    };
  const b = order.booking;
  return {
    detail: (
      <div className="space-y-3">
        {order.passengers.map((p) => (
          <dl key={p.id} className="border-t border-ink/15 pt-3 text-sm">
            <p className="font-semibold text-ink">{p.fullName}</p>
            {[
              ["No. paspor", p.passportNo ?? "-"],
              ["Tanggal lahir", fmtDate(p.birthDate)],
              ["Paspor berlaku s/d", fmtDate(p.passportExpiry)],
            ].map(([label, value]) => (
              <div key={label} className="mt-1 flex justify-between gap-4">
                <dt className="text-ink/60">{label}</dt>
                <dd className="text-right font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        ))}
        {b && (
          <ItineraryCard
            code={b.code}
            segments={
              code.toUpperCase().startsWith("VOA-")
                ? flightsToCairo(b.segments)
                : b.segments
            }
            pnr={b.pnr}
            ticketNumbers={b.ticketNumbers}
            baggage={b.baggage}
            passengers={[]}
          />
        )}
      </div>
    ),
  };
}
