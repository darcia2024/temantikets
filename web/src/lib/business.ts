/**
 * Contact details and service rules the owner edits in Pengaturan.
 * No database here, so client components may import it.
 */
export type Business = {
  /** WhatsApp number in wa.me form: country code first, digits only. */
  ownerWa: string;
  /** Instagram handle without "@". Empty hides it. */
  instagram: string;
  /** VOA papers must be in this many calendar days before arrival (Cairo time). */
  noticeDays: number;
  /** Working days an OK to Board usually takes. */
  otbMinDays: number;
  otbMaxDays: number;
  /** Calendar days a Visa Entry Student usually takes. */
  studentDays: number;
  /** Year written next to the VOA tariff. */
  tariffYear: number;
  /** Shown wherever our VOA price is. */
  allInNote: string;
};

export const DEFAULT_BUSINESS: Business = {
  ownerWa: process.env.OWNER_WA || "6281311506025",
  instagram: "temantiket.co",
  noticeDays: 5,
  otbMinDays: 3,
  otbMaxDays: 4,
  studentDays: 7,
  tariffYear: 2027,
  allInNote: "Harga all in, sudah termasuk biaya visa. Tidak ada bayar lagi di Bandara Kairo.",
};

type Rules = Pick<Business, "noticeDays" | "otbMinDays" | "otbMaxDays" | "studentDays">;

/** "3-4 hari kerja" */
export const otbTime = (b: Rules) =>
  `${b.otbMinDays === b.otbMaxDays ? b.otbMinDays : `${b.otbMinDays}-${b.otbMaxDays}`} hari kerja`;

/** "kurang lebih 1 minggu" */
export const studentVisaTime = (b: Rules) =>
  `kurang lebih ${b.studentDays % 7 === 0 ? `${b.studentDays / 7} minggu` : `${b.studentDays} hari`}`;

/** Texts may hold {batas}, {otb} and {visa}: they follow the numbers above. */
export const fillRules = (text: string, b: Rules) =>
  text
    .replaceAll("{batas}", `H-${b.noticeDays}`)
    .replaceAll("{otb}", otbTime(b))
    .replaceAll("{visa}", studentVisaTime(b));
