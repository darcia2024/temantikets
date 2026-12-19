import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { OG_SIZE, OG_TYPE, type OgPhoto } from "./og-links";

// Each folder is spelled out, so the build only ships these files with the page.
const font = (name: string) => readFile(join(process.cwd(), "src/assets/fonts", name));
const brand = (name: string) => readFile(join(process.cwd(), "public/brand", name));
const picture = (name: OgPhoto) => readFile(join(process.cwd(), "src/assets/og", `${name}.jpg`));

const NAVY = "#0a1f44";
const SKY = "#7ccbfb";
const TRACK = 540;

/** The order's steps as a flight path: flown part solid, the plane on the current step. */
function FlightPath({ done, total }: { done: number; total: number }) {
  const at = total > 1 ? ((done - 1) / (total - 1)) * TRACK : TRACK;
  return (
    <svg width={TRACK + 64} height={64} viewBox={`-32 -32 ${TRACK + 64} 64`}>
      <line x1={0} y1={0} x2={TRACK} y2={0} stroke={SKY} strokeOpacity={0.4} strokeWidth={5} />
      <line x1={0} y1={0} x2={at} y2={0} stroke={SKY} strokeWidth={5} />
      {Array.from({ length: total }, (_, i) => (
        <circle
          key={i}
          cx={(i / Math.max(1, total - 1)) * TRACK}
          cy={0}
          r={8}
          fill={i < done ? SKY : "#4a6a93"}
        />
      ))}
      <circle cx={at} cy={0} r={31} fill={NAVY} />
      <path
        transform={`translate(${at} 0) rotate(90) scale(2.5) translate(-11.5 -12)`}
        fill="white"
        d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
      />
    </svg>
  );
}

/** Large for a short status, smaller for a long one, so it stays inside the navy curve. */
const titleSize = (title: string) => (title.length <= 22 ? 80 : title.length <= 30 ? 68 : 58);

/**
 * Link preview: a photo behind a big navy curve, like the member card.
 * Order links go to one customer, but anyone who gets the link sees this picture,
 * so it never holds a name, an amount, or the order code.
 * Sent as a small JPEG, because WhatsApp skips heavy previews.
 */
export async function previewCard({
  photo,
  kicker,
  title,
  note,
  progress,
}: {
  photo: OgPhoto;
  kicker?: string;
  title: string;
  note?: string;
  progress?: { done: number; total: number };
}): Promise<Response> {
  const [medium, heavy, logo, back] = await Promise.all([
    font("PlusJakartaSans_500Medium.woff"),
    font("PlusJakartaSans_800ExtraBold.woff"),
    brand("logo-white.png"),
    picture(photo),
  ]);
  const curve = (right: number, color: string) => (
    <div
      style={{
        position: "absolute",
        left: right - 1500,
        top: -435,
        width: 1500,
        height: 1500,
        borderRadius: 750,
        background: color,
      }}
    />
  );
  const png = await new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: NAVY,
          color: "white",
          fontFamily: "Plus Jakarta Sans",
          fontWeight: 500,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og, not the browser */}
        <img
          src={`data:image/jpeg;base64,${back.toString("base64")}`}
          alt=""
          width={600}
          height={630}
          style={{ position: "absolute", right: 0, top: 0 }}
        />
        {curve(792, SKY)}
        {curve(772, NAVY)}
        <div
          style={{
            width: 700,
            height: "100%",
            padding: "56px 0 52px 64px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og, not the browser */}
          <img
            src={`data:image/png;base64,${logo.toString("base64")}`}
            alt=""
            width={280}
            height={66}
          />
          <div style={{ display: "flex", flexDirection: "column" }}>
            {kicker && <div style={{ fontSize: 34, color: SKY, marginBottom: 12 }}>{kicker}</div>}
            <div
              style={{
                fontSize: titleSize(title),
                fontWeight: 800,
                lineHeight: 1.04,
                letterSpacing: -1.5,
              }}
            >
              {title}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {note && <div style={{ fontSize: 32 }}>{note}</div>}
            {progress && (
              <div style={{ display: "flex", marginTop: 8, marginLeft: -24 }}>
                {FlightPath(progress)}
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Plus Jakarta Sans", data: medium, weight: 500, style: "normal" },
        { name: "Plus Jakarta Sans", data: heavy, weight: 800, style: "normal" },
      ],
    },
  ).arrayBuffer();
  const jpeg = await sharp(Buffer.from(png)).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": OG_TYPE } });
}