import { previewCard } from "@/lib/og";
import { ORDER_LINKS, type OrderLink } from "@/lib/og-links";

// Three fixed pictures, made once at build time.
export const dynamicParams = false;
export const generateStaticParams = () =>
  Object.keys(ORDER_LINKS).map((jenis) => ({ jenis }));

export async function GET(_: Request, { params }: RouteContext<"/og/[jenis]">) {
  const { jenis } = await params;
  const link = ORDER_LINKS[jenis as OrderLink];
  if (!link) return new Response("Tidak ditemukan", { status: 404 });
  return previewCard(link.card);
}