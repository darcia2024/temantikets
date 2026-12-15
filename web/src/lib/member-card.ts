/** The member card: 16 boxes, one stamp per finished order, prizes at set stamps. */
export const CARD_SLOTS = 16;

export type CardReward = { stamps: number; prize: string };

/** One finished order on the card. */
export type Stamp = { kind: "tiket" | "voa" | "student"; label: string };

export const DEFAULT_CARD_REWARDS: CardReward[] = [
  { stamps: 4, prize: "Voucher makan Rp50.000" },
  { stamps: 8, prize: "Voucher makan Rp100.000" },
  { stamps: 16, prize: "Voucher makan Rp200.000" },
];

/**
 * Where a customer stands. A full card stays full until the next stamp,
 * which starts card number two from the first box.
 */
export function cardState(total: number, rewards: CardReward[]) {
  const card = total > 0 && total % CARD_SLOTS === 0 ? total / CARD_SLOTS : Math.floor(total / CARD_SLOTS) + 1;
  const inCard = total - (card - 1) * CARD_SLOTS;
  return {
    card,
    inCard,
    rewards: [...rewards]
      .sort((a, b) => a.stamps - b.stamps)
      .map((r) => ({ ...r, reached: inCard >= r.stamps, left: Math.max(0, r.stamps - inCard) })),
  };
}

/** "Voucher makan Rp50.000" -> "50rb", to fit in a box on the card. */
export function shortPrize(prize: string): string | null {
  const m = prize.match(/Rp\s?([\d.]+)/i);
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, ""));
  if (!n) return null;
  return n >= 1_000_000 && n % 100_000 === 0 ? `${n / 1_000_000}jt` : n % 1000 === 0 ? `${n / 1000}rb` : null;
}

export type CardClaim = { id: number; card: number; stamps: number; prize: string; givenOn: string };

export type PrizeRow = {
  card: number;
  stamps: number;
  prize: string;
  reached: boolean;
  /** Stamps still needed on that card. */
  left: number;
  claim: CardClaim | null;
};

/**
 * Every prize on every card the customer has started, with what was handed over.
 * A prize given and later removed from the settings still shows, as given.
 */
export function prizeList(total: number, rewards: CardReward[], claims: CardClaim[]): PrizeRow[] {
  const { card, inCard } = cardState(total, rewards);
  const rows: PrizeRow[] = [];
  for (let c = 1; c <= card; c++) {
    const have = c < card ? CARD_SLOTS : inCard;
    for (const r of rewards) {
      const claim = claims.find((x) => x.card === c && x.stamps === r.stamps) ?? null;
      rows.push({
        card: c,
        stamps: r.stamps,
        prize: claim?.prize ?? r.prize,
        reached: have >= r.stamps,
        left: Math.max(0, r.stamps - have),
        claim,
      });
    }
  }
  for (const x of claims)
    if (!rows.some((r) => r.claim === x))
      rows.push({ card: x.card, stamps: x.stamps, prize: x.prize, reached: true, left: 0, claim: x });
  return rows.sort((a, b) => a.card - b.card || a.stamps - b.stamps);
}