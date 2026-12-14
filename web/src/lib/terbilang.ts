const ONES = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];

function words(n: number): string {
  if (n < 12) return ONES[n];
  if (n < 20) return `${ONES[n - 10]} belas`;
  if (n < 100) return `${ONES[Math.floor(n / 10)]} puluh ${words(n % 10)}`;
  if (n < 200) return `seratus ${words(n - 100)}`;
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} ratus ${words(n % 100)}`;
  if (n < 2000) return `seribu ${words(n - 1000)}`;
  if (n < 1e6) return `${words(Math.floor(n / 1000))} ribu ${words(n % 1000)}`;
  if (n < 1e9) return `${words(Math.floor(n / 1e6))} juta ${words(n % 1e6)}`;
  return `${words(Math.floor(n / 1e9))} miliar ${words(n % 1e9)}`;
}

/** A Rupiah amount in words, as on a paper invoice: "enam juta lima ratus ribu rupiah". */
export function terbilang(amount: number): string {
  const n = Math.round(amount);
  if (!Number.isFinite(n) || n <= 0 || n >= 1e12) return "";
  return `${words(n).replace(/\s+/g, " ").trim()} rupiah`;
}
