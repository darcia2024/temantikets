import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { OG_SIZE, OG_TYPE, type OgScene } from "./og-links";

// Each folder is spelled out, so the build only ships these files with the page.
const font = (name: string) => readFile(join(process.cwd(), "src/assets/fonts", name));
const brand = (name: string) => readFile(join(process.cwd(), "public/brand", name));
const background = (scene: OgScene) =>
  readFile(join(process.cwd(), "src/assets/og", `${scene}.jpg`));

const TRACK = 440;

/** The order's steps as a flight path: flown part solid, the plane on the current step. */
function FlightPath({ done, total }: { done: number; total: number }) {
  const at = total > 1 ? ((done - 1) / (total - 1)) * TRACK : TRACK;
  const x = (i: number) => (i / Math.max(1, total - 1)) * TRACK;
  const gap = 34; // clear air around the plane
  return (
    <svg width={TRACK + 60} height={60} viewBox={`-30 -30 ${TRACK + 60} 60`}>
      {at - gap > 0 && <line x1={0} y1={0} x2={at - gap} y2={0} stroke="white" strokeWidth={3} />}
      {at + gap < TRACK && (
        <line x1={at + gap} y1={0} x2={TRACK} y2={0} stroke="white" strokeOpacity={0.45} strokeWidth={3} />
      )}
      {Array.from({ length: total }, (_, i) =>
        i === done - 1 ? null : (
          <circle key={i} cx={x(i)} cy={0} r={6} fill={i < done ? "white" : "#b5d9f3"} />
        ),
      )}
      <path
        transform={`translate(${at} 0) rotate(90) scale(2.2) translate(-11.5 -12)`}
        fill="white"
        d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
      />
    </svg>
  );
}

/** Large for a short status, smaller for a long one, so it stays on the plain blue. */
const titleSize = (title: string) => (title.length <= 22 ? 80 : title.length <= 30 ? 66 : 58);

/**
 * Link preview: a sky blue travel poster, with a picture that matches the words.
 * Order links go to one customer, but anyone who gets the link sees this picture,
 * so it never holds a name, an amount, or the order code.
 * Sent as a small JPEG, because WhatsApp skips heavy previews.
 */
export async function previewCard({
  scene,
  kicker,
  title,
  note,
  progress,
}: {
  scene: OgScene;
  kicker?: string;
  title: string;
  note?: string;
  progress?: { done: number; total: number };
}): Promise<Response> {
  const [medium, bold, logo, back] = await Promise.all([
    font("PlusJakartaSans_500Medium.woff"),
    font("PlusJakartaSans_700Bold.woff"),
    brand("logo-white.png"),
    background(scene),
  ]);
  const png = await new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          color: "white",
          fontFamily: "Plus Jakarta Sans",
          fontWeight: 500,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og, not the browser */}
        <img
          src={`data:image/jpeg;base64,${back.toString("base64")}`}
          alt=""
          width={1200}
          height={630}
          style={{ position: "absolute", left: 0, top: 0 }}
        />
        <div
          style={{
            width: 700,
            height: "100%",
            padding: "60px 0 56px 68px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og, not the browser */}
          <img
            src={`data:image/png;base64,${logo.toString("base64")}`}
            alt=""
            width={255}
            height={60}
          />
          <div style={{ display: "flex", flexDirection: "column" }}>
            {kicker && <div style={{ fontSize: 32, marginBottom: 14 }}>{kicker}</div>}
            <div
              style={{
                fontSize: titleSize(title),
                fontWeight: 700,
                lineHeight: 1.08,
                letterSpacing: -2,
              }}
            >
              {title}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {note && <div style={{ fontSize: 30 }}>{note}</div>}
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
        { name: "Plus Jakarta Sans", data: bold, weight: 700, style: "normal" },
      ],
    },
  ).arrayBuffer();
  const jpeg = await sharp(Buffer.from(png)).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { "Content-Type": OG_TYPE } });
}
