/** The member card: 16 boxes, one stamp per finished order, prizes at set stamps. */
export const CARD_SLOTS = 16;

export type CardReward = { stamps: number; prize: string };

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