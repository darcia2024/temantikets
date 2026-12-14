import { fail } from "./action";
import type { VoaTier } from "./settings";

/** One typed line of the tariff table. */
export type TierInput = { label: string | null; minPax: string | null; rate: string | null };

/**
 * Turns the typed table into tiers. Only "from how many people" is asked: each tier
 * runs until the next one starts, so groups can never fall in a gap or in two tiers.
 */
export function buildTiers(rows: TierInput[]): VoaTier[] {
  const typed = rows
    .filter((r) => r.label || r.minPax || r.rate)
    .map((r) => {
      const minPax = Number(r.minPax);
      if (!r.minPax || !Number.isInteger(minPax) || minPax < 1 || minPax > 200)
        fail("Kolom mulai berapa orang harus angka 1 sampai 200.");
      const rateUsd = r.rate == null ? null : Number(r.rate.replace(",", "."));
      if (rateUsd != null && !(rateUsd > 0)) fail("Tarif VOA harus angka lebih dari 0, atau kosongkan untuk nego.");
      return { label: r.label, minPax, rateUsd };
    })
    .sort((a, b) => a.minPax - b.minPax);
  if (!typed.length) fail("Isi minimal satu tarif VOA.");
  if (typed[0].minPax !== 1) fail("Tarif pertama harus mulai dari 1 orang.");
  return typed.map((t, i) => {
    const next = typed[i + 1];
    if (next?.minPax === t.minPax) fail(`Ada dua tarif yang mulai dari ${t.minPax} orang.`);
    const maxPax = next ? next.minPax - 1 : null;
    const label =
      t.label?.slice(0, 40) ??
      (maxPax == null ? `${t.minPax} orang atau lebih` : maxPax === t.minPax ? `${t.minPax} orang` : `${t.minPax}-${maxPax} orang`);
    return { label, minPax: t.minPax, maxPax, rateUsd: t.rateUsd };
  });
}

/** "1 orang US$280, mulai 2 orang US$230/orang" */
export const tariffText = (tiers: VoaTier[]) =>
  tiers
    .filter((t) => t.rateUsd != null)
    .map((t) =>
      t.maxPax == null
        ? `mulai ${t.minPax} orang US$${t.rateUsd}/orang`
        : t.maxPax === t.minPax
          ? `${t.minPax} orang US$${t.rateUsd}${t.minPax > 1 ? "/orang" : ""}`
          : `${t.minPax}-${t.maxPax} orang US$${t.rateUsd}/orang`,
    )
    .join(", ");
