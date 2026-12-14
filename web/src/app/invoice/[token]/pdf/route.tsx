import { invoicePdf } from "@/components/invoice-pdf";
import { canOpenInvoice } from "@/lib/invoice-access";
import { invoiceDoc } from "@/lib/invoice-doc";
import { findPayOrder } from "@/lib/pay-link";
import { getSettings } from "@/lib/settings";

export async function GET(_req: Request, { params }: RouteContext<"/invoice/[token]/pdf">) {
  const { token } = await params;
  const o = await findPayOrder(token);
  if (!o) return new Response("Invoice tidak ditemukan.", { status: 404 });
  const settings = await getSettings();
  // Not unlocked yet: the invoice page asks for the password.
  if (!(await canOpenInvoice(token, settings.invoicePassword)))
    return new Response(null, { status: 303, headers: { Location: `/invoice/${token}` } });

  const doc = await invoiceDoc(o, token, settings);
  const pdf = await invoicePdf(doc);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Invoice-Temantiket-${doc.code.replace(/[^\w-]/g, "")}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
