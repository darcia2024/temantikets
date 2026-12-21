/**
 * Draws Temantiket's stamps once, as files the invoice uses on the web and in the PDF:
 * public/brand/stamp.svg and .png (the company stamp) and public/brand/lunas.svg and .png (paid in full). The lettering is turned into outlines, so
 * the stamp looks the same everywhere, with or without the font installed.
 *
 *   npx tsx scripts/make-stamp.mts
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";
import sharp from "sharp";

const root = process.cwd();
const load = (file: string) => fontkit.openSync(path.join(root, "src/assets/fonts", file)) as fontkit.Font;
const bold = load("IBMPlexSans-Bold.ttf");
const semi = load("IBMPlexSans-SemiBold.ttf");

const INK = "#0369a1";
const C = 70; // centre of the 140 x 140 drawing

/** Outline of one glyph, scaled to `size`, turned by `angle` (radians) and put at x, y. */
function glyphAt(font: fontkit.Font, glyph: fontkit.Glyph, size: number, x: number, y: number, angle: number, sx = 1): string {
  const k = size / font.unitsPerEm;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // Font units point up; the drawing's y points down.
  const at = (gx: number, gy: number) => {
    const px = gx * k * sx;
    const py = -gy * k;
    return `${(x + px * cos - py * sin).toFixed(2)} ${(y + px * sin + py * cos).toFixed(2)}`;
  };
  let d = "";
  for (const c of glyph.path.commands) {
    const a = c.args;
    if (c.command === "moveTo") d += `M${at(a[0], a[1])}`;
    else if (c.command === "lineTo") d += `L${at(a[0], a[1])}`;
    else if (c.command === "quadraticCurveTo") d += `Q${at(a[0], a[1])} ${at(a[2], a[3])}`;
    else if (c.command === "bezierCurveTo") d += `C${at(a[0], a[1])} ${at(a[2], a[3])} ${at(a[4], a[5])}`;
    else if (c.command === "closePath") d += "Z";
  }
  return d;
}

/** A line of text, centred on x, its baseline on y, squeezed to `fit` wide when given. */
function line(font: fontkit.Font, text: string, size: number, y: number, spacing = 0, fit?: number, cx = C): string {
  const run = font.layout(text);
  const k = size / font.unitsPerEm;
  const widths = run.positions.map((p) => p.xAdvance * k + spacing);
  const natural = widths.reduce((a, b) => a + b, 0) - spacing;
  // Letters and gaps narrowed alike, so the line comes out `fit` wide.
  const squeeze = fit ? fit / natural : 1;
  let x = cx - (natural * squeeze) / 2;
  let d = "";
  run.glyphs.forEach((g, i) => {
    d += glyphAt(font, g, size, x, y, 0, squeeze);
    x += widths[i] * squeeze;
  });
  return d;
}

/**
 * Text bent along a circle of radius r around the centre, its middle at `mid` (radians, 0 = top,
 * clockwise). `outside`: the letters stand on the circle with their feet towards the centre
 * (the top of a stamp). Otherwise they hang from it, read along the bottom.
 */
function arc(font: fontkit.Font, text: string, size: number, r: number, spacing: number, outside: boolean): string {
  const run = font.layout(text);
  const k = size / font.unitsPerEm;
  const widths = run.positions.map((p) => p.xAdvance * k + spacing);
  const total = widths.reduce((a, b) => a + b, 0) - spacing;
  let d = "";
  let s = -total / 2; // distance along the arc from its middle
  run.glyphs.forEach((g, i) => {
    const centre = s + (widths[i] - spacing) / 2;
    const t = centre / r; // angle of this letter's middle
    if (outside) {
      // Angle from the top, clockwise; the letter's baseline is the tangent there.
      const x = C + r * Math.sin(t);
      const y = C - r * Math.cos(t);
      const half = (widths[i] - spacing) / 2;
      d += glyphAt(font, g, size, x - half * Math.cos(t), y - half * Math.sin(t), t);
    } else {
      // Along the bottom, read left to right, tops towards the centre: from the bottom,
      // the letters further right sit higher up the circle and lean the other way.
      const x = C + r * Math.sin(t);
      const y = C + r * Math.cos(t);
      const half = (widths[i] - spacing) / 2;
      d += glyphAt(font, g, size, x - half * Math.cos(-t), y - half * Math.sin(-t), -t);
    }
    s += widths[i];
  });
  return d;
}

const star = (x: number, y: number, r: number) => {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.42 : r;
    d += `${i ? "L" : "M"}${(x + rr * Math.cos(a)).toFixed(2)} ${(y + rr * Math.sin(a)).toFixed(2)}`;
  }
  return `${d}Z`;
};

const text = [
  arc(bold, "PT DARCIA TEMANTARA GLOBAL", 9, 50, 0.7, true),
  arc(bold, "JAKARTA", 9.5, 57.5, 1.6, false),
  star(C - 54 * Math.sin(0.66), C + 54 * Math.cos(0.66), 3.6),
  star(C + 54 * Math.sin(0.66), C + 54 * Math.cos(0.66), 3.6),
  line(bold, "TEMANTIKET", 13.5, 74.6, 0, 76),
  line(semi, "TIKET & VISA", 6.4, 91, 1.4),
  line(semi, "SEJAK 2019", 6.4, 100, 1.4),
].join("");

const mark = `data:image/png;base64,${readFileSync(path.join(root, "public/brand/mark-blue.png")).toString("base64")}`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 140 140" width="140" height="140">
  <defs>
    <filter id="ink" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="noise"/>
      <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 1.75" result="holes"/>
      <feComposite in="SourceGraphic" in2="holes" operator="in" result="inked"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="1" seed="3" result="warp"/>
      <feDisplacementMap in="inked" in2="warp" scale="1.6"/>
    </filter>
    <filter id="tint" x="0" y="0" width="100%" height="100%">
      <feFlood flood-color="${INK}" result="c"/>
      <feComposite in="c" in2="SourceAlpha" operator="in"/>
    </filter>
  </defs>
  <g filter="url(#ink)" fill="${INK}" stroke="${INK}">
    <circle cx="${C}" cy="${C}" r="67" fill="none" stroke-width="3"/>
    <circle cx="${C}" cy="${C}" r="62.5" fill="none" stroke-width="1"/>
    <circle cx="${C}" cy="${C}" r="44" fill="none" stroke-width="1.4"/>
    <path d="M 27 60.5 H 113 M 27 79.5 H 113" fill="none" stroke-width="1.4"/>
    <path d="${text}" stroke="none"/>
    <image href="${mark}" xlink:href="${mark}" x="56" y="31" width="28" height="27" preserveAspectRatio="xMidYMid meet" filter="url(#tint)"/>
  </g>
</svg>
`;

writeFileSync(path.join(root, "public/brand/stamp.svg"), svg);
await sharp(Buffer.from(svg), { density: 72 * 5 }).resize(560, 560).png().toFile(path.join(root, "public/brand/stamp.png"));
console.log("public/brand/stamp.svg and stamp.png written");

// The green "paid" stamp, laid over a settled invoice. A rectangle, unlike the round company one.
const GREEN = "#15803d";
const W = 200;
const H = 92;
const lunasWord = line(bold, "LUNAS", 44, 63.5, 0, 136, W / 2);
const lunasText = [
  line(bold, "TEMANTIKET", 8.5, 21, 2.6, undefined, W / 2),
  line(semi, "TERIMA KASIH", 8, 82, 2.4, undefined, W / 2),
].join("");
const lunas = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <filter id="ink" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="11" result="noise"/>
      <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 1.75" result="holes"/>
      <feComposite in="SourceGraphic" in2="holes" operator="in" result="inked"/>
      <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="1" seed="5" result="warp"/>
      <feDisplacementMap in="inked" in2="warp" scale="1.6"/>
    </filter>
  </defs>
  <g filter="url(#ink)" fill="${GREEN}" stroke="${GREEN}">
    <rect x="3" y="3" width="${W - 6}" height="${H - 6}" rx="10" fill="none" stroke-width="3.5"/>
    <rect x="9" y="9" width="${W - 18}" height="${H - 18}" rx="6" fill="none" stroke-width="1.2"/>
    <path d="M 34 26.5 H 166 M 34 71 H 166" fill="none" stroke-width="1.2"/>
    <path d="${lunasText}" stroke="none"/>
    <path d="${lunasWord}" stroke="none"/>
  </g>
</svg>
`;
writeFileSync(path.join(root, "public/brand/lunas.svg"), lunas);
await sharp(Buffer.from(lunas), { density: 72 * 5 }).resize(W * 4, H * 4).png().toFile(path.join(root, "public/brand/lunas.png"));
console.log("public/brand/lunas.svg and lunas.png written");