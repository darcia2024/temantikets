export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/jpeg";

/** Travel-poster pictures in src/assets/og, 1200 x 630, plain blue on the left where the words go. */
export type OgScene =
  | "beranda"
  | "paspor"
  | "otb"
  | "tiket"
  | "berangkat"
  | "azhar"
  | "invoice"
  | "bayar"
  | "kwitansi";

export const ORDER_LINKS = {
  invoice: {
    title: "Invoice Temantiket",
    description: "Buka untuk melihat rincian pesanan dan tagihanmu.",
    card: { scene: "invoice", title: "Invoice pesananmu", note: "Rincian pesanan dan tagihan" },
  },
  bayar: {
    title: "Pembayaran Temantiket",
    description: "Buka untuk melihat cara bayar dan mengirim bukti transfer.",
    card: { scene: "bayar", title: "Pembayaran pesananmu", note: "Cara bayar dan kirim bukti transfer" },
  },
  kwitansi: {
    title: "Kwitansi Temantiket",
    description: "Bukti pembayaran pesananmu di Temantiket.",
    card: { scene: "kwitansi", title: "Kwitansi pembayaran", note: "Bukti pembayaran pesananmu" },
  },
} as const;
export type OrderLink = keyof typeof ORDER_LINKS;

/** Link preview for a private order page: a fixed text and picture, the same for every order. */
export function orderLinkMetadata(kind: OrderLink, title: string) {
  const l = ORDER_LINKS[kind];
  return {
    title,
    description: l.description,
    robots: { index: false },
    openGraph: {
      type: "website" as const,
      locale: "id_ID",
      siteName: "Temantiket",
      title: l.title,
      description: l.description,
      images: [{ url: `/og/${kind}`, ...OG_SIZE, type: OG_TYPE, alt: l.title }],
    },
  };
}
export type LinkCard = { image: string; title: string; description: string };

/**
 * The picture WhatsApp shows with a message. It only looks at the first link, so a file link
 * placed first means no picture at all. `lacak` is the text of the order's own tracking link.
 */
export function messageCard(text: string, lacak: { title: string; description: string }): LinkCard | null {
  const url = /https?:\/\/\S+/.exec(text)?.[0];
  if (!url || !URL.canParse(url)) return null;
  const [, page, key] = new URL(url).pathname.split("/");
  if (!page)
    return { image: "/opengraph-image", title: "Temantiket", description: "Tiket Jakarta Kairo dan visa Mesir." };
  if (page === "lacak" && key) return { image: `/lacak/${key}/opengraph-image`, ...lacak };
  if (page in ORDER_LINKS) {
    const { title, description } = ORDER_LINKS[page as OrderLink];
    return { image: `/og/${page}`, title, description };
  }
  return null;
}