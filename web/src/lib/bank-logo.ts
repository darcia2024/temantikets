/** Logos of banks we show next to an account line, by a word in that line. */
const LOGOS = [{ match: /\bmandiri\b/i, name: "Mandiri", file: "mandiri" }];

export function bankLogo(line: string) {
  const l = LOGOS.find((b) => b.match.test(line));
  return l ? { name: l.name, web: `/bank/${l.file}.webp`, png: `public/bank/${l.file}.png` } : null;
}