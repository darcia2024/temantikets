import { previewCard } from "@/lib/og";
import { OG_SIZE, OG_TYPE } from "@/lib/og-links";

// Preview card shown when the site link is shared (WhatsApp, Facebook, Google).
export const alt =
  "Temantiket: tiket Jakarta–Kairo dan Visa on Arrival Mesir, foto piramida Giza";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default function Image() {
  return previewCard({
    photo: "voa",
    kicker: "Melayani sejak 2019",
    title: "Jakarta ke Kairo",
    note: "Tiket pesawat dan Visa on Arrival Mesir",
  });
}