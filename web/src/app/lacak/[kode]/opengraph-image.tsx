import { lacakOrder } from "@/lib/lacak";
import { lacakPreview } from "@/lib/lacak-preview";
import { previewCard } from "@/lib/og";
import { OG_SIZE, OG_TYPE } from "@/lib/og-links";

export const alt = "Status order Temantiket";
export const size = OG_SIZE;
export const contentType = OG_TYPE;
// The picture shows the order's status, so it is drawn fresh each time.
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ kode: string }> }) {
  const { kode } = await params;
  return previewCard(lacakPreview(await lacakOrder(decodeURIComponent(kode))));
}