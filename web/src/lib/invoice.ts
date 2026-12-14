import type { PayPlan } from "@/db/schema";
import type { Balance } from "./payments";

export type Bill = {
  /** What this bill is for, e.g. "DP 50%". */
  label: string;
  /** What is asked now, in the order's currency. Null while there is no price yet. */
  amount: number | null;
  /** When to pay, or what is still to come. */
  note: string | null;
  /** Payment kind the owner most likely records for it. */
  kind: "dp" | "pelunasan" | "penuh";
};

type BillOrder = {
  kind: "booking" | "voa" | "student";
  status: string;
  payPlan?: PayPlan;
};

const round = (n: number) => Math.round(n * 100) / 100;
const BEFORE_OTB = ["konfirmasi", "dokumen", "dp"];

/** What the customer is asked to pay at this moment. Balances come from ledger.ts. */
export function billNow(order: BillOrder, bal: Pick<Balance, "total" | "paid" | "due">): Bill {
  const { total, paid, due } = bal;
  const rest = paid > 0 ? "pelunasan" : "penuh";
  if (order.status === "batal") return { label: "Order dibatalkan", amount: 0, note: null, kind: rest };
  if (total == null || due == null)
    return { label: "Harga belum ditentukan", amount: null, note: "Kami kabari lewat WhatsApp.", kind: rest };
  if (due === 0) return { label: "Lunas", amount: 0, note: null, kind: rest };

  if (order.kind === "voa" && BEFORE_OTB.includes(order.status)) {
    if (order.payPlan === "akhir")
      return {
        label: paid > 0 ? "Sisa tagihan" : "Total tagihan",
        amount: due,
        note: "Dibayar sekaligus setelah OK to Board terbit.",
        kind: rest,
      };
    const deposit = round(total / 2 - paid);
    if (order.status !== "dp" && deposit > 0.01)
      return {
        label: paid > 0 ? "Sisa DP 50%" : "DP 50%",
        amount: deposit,
        note: "Sisanya dilunasi setelah OK to Board terbit.",
        kind: "dp",
      };
    return { label: "Sisa tagihan", amount: due, note: "Dilunasi setelah OK to Board terbit.", kind: rest };
  }
  return { label: paid > 0 ? "Pelunasan" : "Total tagihan", amount: due, note: null, kind: rest };
}
