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