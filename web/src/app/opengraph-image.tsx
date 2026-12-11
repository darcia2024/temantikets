import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// Preview card shown when the site link is shared (WhatsApp, Facebook, Google).
export const alt =
  "Temantiket: tiket Jakarta–Kairo dan Visa Munakhabat Mesir, foto customer di Bandara Kairo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  const photo = await readFile(
    join(process.cwd(), "public/photos/voa/keluarga-umrah-mesir.jpg"),
  );
  const src = `data:image/jpeg;base64,${photo.toString("base64")}`;

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background:
          "linear-gradient(150deg, #035f93 0%, #0373b0 55%, #0a86c6 100%)",
        color: "white",
        padding: 56,
        gap: 48,
      }}
    >
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: -0.5 }}>
          temantiket
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 68, fontWeight: 700, lineHeight: 1.05 }}>
            Jakarta – Kairo.
          </div>
          <div
            style={{
              fontSize: 40,
              fontWeight: 600,
              lineHeight: 1.15,
              color: "#d7efff",
            }}
          >
            Tiket pesawat + Visa Munakhabat Mesir
          </div>
          <div style={{ fontSize: 26, color: "#e8f5ff", lineHeight: 1.35 }}>
            OK to Board · Mandub di gate Kairo · pesan lewat WhatsApp
          </div>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          {["Mahasiswa", "Keluarga", "Rombongan", "Sejak 2019"].map((t) => (
            <div
              key={t}
              style={{
                display: "flex",
                fontSize: 22,
                padding: "8px 18px",
                borderRadius: 999,
                background: "rgba(255,255,255,0.16)",
              }}
            >
              {t}
            </div>
          ))}
        </div>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- rendered by next/og, not the browser */}
      <img
        src={src}
        alt=""
        width={414}
        height={518}
        style={{
          width: 414,
          height: 518,
          borderRadius: 28,
          objectFit: "cover",
          border: "6px solid white",
        }}
      />
    </div>,
    size,
  );
}
