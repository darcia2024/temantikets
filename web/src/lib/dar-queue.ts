import { after } from "next/server";

/** The link to the DAR dashboard is on once the secret is filled in. See dar-sync.ts. */
export const darConnected = () => !!process.env.DAR_SYNC_SECRET;

const CHANGES_INVOICES = new Set([
  "booking",
  "booking_change",
  "voa",
  "student_visa",
  "payment",
  "payment_proof",
  "agent_ledger",
  // A supplier refund on a cancelled ticket changes that ticket's cost.
  "supplier_ledger",
  "customer",
  "passenger",
  "settings",
  "demo",
]);

/** Called for every audited change; sends once the owner's page has been answered. */
export function queueDarSync(entity: string): void {
  if (!darConnected() || !CHANGES_INVOICES.has(entity)) return;
  // Loaded only when needed: audit() is used by modules that dar-sync.ts itself depends on.
  after(async () => {
    const { syncDar } = await import("./dar-sync");
    await syncDar();
  });
}
