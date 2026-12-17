import { type CardReward, DEFAULT_CARD_REWARDS } from "./member-card";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { DEFAULT_BUSINESS, type Business } from "./business";
import { DEFAULT_FAQS, type Faq } from "./faq";
import type { AgentMissionService } from "@/db/schema";

export type VoaTier = { label: string; minPax: number; maxPax: number | null; rateUsd: number | null };

export type Settings = {
  /** Rupiah per 1 unit of currency */
  rates: { USD: number; EGP: number };
  /** What one VOA costs us per person, in USD. Typed in by the owner; owner pages only. */
  voaCostUsd: number | null;
  /** What a pickup by our own team in Cairo costs. Owner pages only; empty until typed in. */
  pickup: { feeIdr: number | null; transportIdr: number | null };
  voaTiers: VoaTier[];
  /** People who may hold EGP cash on behalf of Temantiket */
  cashHolders: string[];
  /** Shown on pay links and in the member area. Free text, one account per line. */
  bankAccounts: string;
  points: PointRules;
  games: GameRules;
  /** Prizes on the member card, by number of stamps. */
  cardRewards: CardReward[];
  agent: AgentRules;
  /** Daily poster missions and levels for agents. */
  agentMissions: AgentMissionRules;
  offers: Offers;
  proof: Proof;
  business: Business;
  faqs: Faq[];
  /** Also send the profit of each order to the owner's DAR dashboard */
  darProfit: boolean;
  /** Asked before a customer sees an invoice. Empty: the link alone opens it. */
  invoicePassword: string;
  /** Who signs the invoice: the bank account holder. The signature itself is in invoice-sign.ts. */
  invoiceSigner: string;
  /** About the signer, one line each, under the name. */
  invoiceSignerInfo: string;
  /** Show a VOA invoice in Rupiah too, with the owner's dollar rate. */
  invoiceRupiah: boolean;
};

export type GameRules = {
  /** Games in the member area */
  enabled: boolean;
  /** Most points one customer can win by playing per day; 0 = just for fun */
  dailyMax: number;
};

export type AgentRules = {
  /** Commission per issued ticket, per passenger, in Rupiah */
  ticketOnewayIdr: number;
  ticketReturnIdr: number;
  /** Commission per paid-off VOA order, in USD: the same however many people (the key name is historical) */
  voaPerPaxUsd: number;
};

export type AgentPoster = {
  /** Share token of the uploaded poster file; null until the owner uploads one. */
  token: string | null;
  /** Text the agent sends with the poster; their own link is added after it. */
  caption: string;
};

export type AgentMissionRules = {
  enabled: boolean;
  /** Level points for one ticked mission */
  pointsPerMission: number;
  /** Level points needed for each next level */
  pointsPerLevel: number;
  /** Cash bonus per level, in Rupiah, added to the commission balance. The last one repeats. */
  levelRewardsIdr: number[];
  /** Agent fee for one airport pickup, in Rupiah (into the commission balance) */
  pickupFeeIdr: number;
  /** Level points for one airport pickup */
  pickupPoints: number;
  posters: Record<AgentMissionService, AgentPoster>;
};

export const DEFAULT_AGENT_MISSIONS: AgentMissionRules = {
  enabled: true,
  pointsPerMission: 10,
  pointsPerLevel: 150,
  levelRewardsIdr: [50_000, 75_000, 100_000, 150_000, 200_000],
  pickupFeeIdr: 200_000,
  pickupPoints: 10,
  posters: {
    tiket: {
      token: null,
      caption: "Mau pulang kampung atau balik ke Kairo? Temantiket bandingkan beberapa maskapai Jakarta ⇄ Kairo dan kirim harga terbaru lewat WhatsApp.",
    },
    voa: {
      token: null,
      caption: "Masuk Mesir pakai Visa on Arrival? Temantiket urus OK to Board sebelum berangkat, lalu Mandub jemput di gate Bandara Kairo sampai keluar.",
    },
    student: {
      token: null,
      caption: "Visa Entry Student Mesir diurus di Jakarta sebelum berangkat, paspor dikirim balik ke rumah.",
    },
  },
};

export type Offers = {
  /** Void ticket (for document requirements), in Rupiah */
  voidTicketIdr: number;
  /** Visa Entry Student processed in Jakarta, shipping the passport back included */
  studentVisaIdr: number;
};

export type Testimonial = { name: string; info: string; text: string };

export type Proof = {
  /** Travellers served before this website existed; added to the count from the database */
  travelersBefore: number;
  testimonials: Testimonial[];
};

export type PointRules = {
  /** 1 point for every this many Rupiah of ticket margin */
  idrPerPoint: number;
  /** Points per person on a paid-off VOA order */
  voaPerPax: number;
  /** Points for the referrer when a friend's first order is issued */
  referralBonus: number;
  /** What 1 point is worth when redeemed, in Rupiah */
  pointValueIdr: number;
};

// Owner's 2027 Visa on Arrival tariff, including Mandub assistance.
export const DEFAULT_SETTINGS: Settings = {
  // The owner's working rates: Rp18.350 per US$1, and Rp1 juta = 2.950 LE.
  rates: { USD: 18350, EGP: 1_000_000 / 2950 },
  voaCostUsd: null,
  voaTiers: [
    { label: "Sendiri", minPax: 1, maxPax: 1, rateUsd: 280 },
    { label: "Dua orang atau lebih", minPax: 2, maxPax: null, rateUsd: 230 },
  ],
  cashHolders: ["owner"],
  bankAccounts: "",
  // Defaults: Rp500.000 margin = 50 points = Rp5.000; a referral = 500 points = Rp50.000.
  points: { idrPerPoint: 10000, voaPerPax: 20, referralBonus: 500, pointValueIdr: 100 },
  games: { enabled: true, dailyMax: 5 },
  pickup: { feeIdr: null, transportIdr: null },
  cardRewards: DEFAULT_CARD_REWARDS,
  agent: { ticketOnewayIdr: 100_000, ticketReturnIdr: 200_000, voaPerPaxUsd: 15 },
  agentMissions: DEFAULT_AGENT_MISSIONS,
  offers: { voidTicketIdr: 200_000, studentVisaIdr: 1_300_000 },
  proof: { travelersBefore: 0, testimonials: [] },
  business: DEFAULT_BUSINESS,
  faqs: DEFAULT_FAQS,
  darProfit: false,
  invoicePassword: "007",
  invoiceSigner: "",
  invoiceSignerInfo: "Pemilik Temantiket\nMelayani rute Jakarta-Kairo sejak 2019",
  invoiceRupiah: false,
};

async function savedSettings(): Promise<Partial<Settings>> {
  const db = await getDb();
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, "app") });
  return (row?.value as Partial<Settings>) ?? {};
}

export async function getSettings(): Promise<Settings> {
  const saved = await savedSettings();
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    points: { ...DEFAULT_SETTINGS.points, ...saved.points },
    games: { ...DEFAULT_SETTINGS.games, ...saved.games },
    pickup: { ...DEFAULT_SETTINGS.pickup, ...saved.pickup },
    cardRewards: Array.isArray(saved.cardRewards) ? saved.cardRewards : DEFAULT_CARD_REWARDS,
    agent: { ...DEFAULT_SETTINGS.agent, ...saved.agent },
    agentMissions: {
      ...DEFAULT_AGENT_MISSIONS,
      ...saved.agentMissions,
      posters: { ...DEFAULT_AGENT_MISSIONS.posters, ...saved.agentMissions?.posters },
    },
    offers: { ...DEFAULT_SETTINGS.offers, ...saved.offers },
    proof: { ...DEFAULT_SETTINGS.proof, ...saved.proof },
    business: { ...DEFAULT_SETTINGS.business, ...saved.business },
  };
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  const db = await getDb();
  // Only what was really typed in is stored, so untouched settings keep following the defaults.
  const value = { ...(await savedSettings()), ...patch };
  await db
    .insert(schema.settings)
    .values({ key: "app", value })
    .onConflictDoUpdate({ target: schema.settings.key, set: { value, updatedAt: new Date() } });
}

export function voaTierFor(tiers: VoaTier[], pax: number): VoaTier | undefined {
  return tiers.find((t) => pax >= t.minPax && (t.maxPax == null || pax <= t.maxPax));
}
