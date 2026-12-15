"use client";

import { useCallback, useRef, useState } from "react";
import { ARCADE } from "@/lib/game-data";
import { ResultPanel, useFinish } from "./result";
import { FIELD, INK, Stage, StageNote } from "./stage";

const GAP_X = 215; // between two gates
const KM = 250 / GAP_X; // a gate is 250 km
const CAIRO = 9000;
const PLANE_X = 92;
const GROUND = 34;

type Gate = { x: number; mid: number; gap: number };
type Round = { y: number; v: number; travel: number; gates: Gate[]; time: number };

const fresh = (): Round => ({ y: 215, v: 0, travel: 0, gates: [], time: 0 });
const km = (r: Round) => Math.floor(r.travel * KM);
const fmt = (n: number) => n.toLocaleString("id-ID");

function cloud(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.beginPath();
  c.arc(x, y, 14 * s, 0, 7);
  c.arc(x + 18 * s, y - 8 * s, 18 * s, 0, 7);
  c.arc(x + 38 * s, y, 14 * s, 0, 7);
  c.rect(x, y, 38 * s, 14 * s);
  c.fill();
}

function pyramid(c: CanvasRenderingContext2D, x: number, w: number, h: number) {
  const base = FIELD.h - GROUND;
  c.beginPath();
  c.moveTo(x, base);
  c.lineTo(x + w / 2, base - h);
  c.lineTo(x + w, base);
  c.fill();
}

function draw(c: CanvasRenderingContext2D, r: Round) {
  const { w, h } = FIELD;
  c.fillStyle = INK.pale;
  c.fillRect(0, 0, w, h);
  // Far things slide slower than near ones.
  c.fillStyle = INK.mist;
  for (let i = 0; i < 4; i++) {
    const x = ((i * 140 - r.travel * 0.15) % 560 + 560) % 560 - 80;
    cloud(c, x, 70 + ((i * 97) % 170), 0.9 + (i % 2) * 0.4);
  }
  for (let i = 0; i < 3; i++) {
    const x = ((i * 200 - r.travel * 0.35) % 600 + 600) % 600 - 160;
    c.fillStyle = INK.soft;
    pyramid(c, x, 170, 96);
    pyramid(c, x + 105, 110, 60);
  }
  // Gates: a storm cloud hanging down, a minaret standing up.
  for (const g of r.gates) {
    const top = g.mid - g.gap / 2;
    const bottom = g.mid + g.gap / 2;
    c.fillStyle = INK.white;
    c.fillRect(g.x + 4, 0, 48, Math.max(0, top - 20));
    c.beginPath();
    c.arc(g.x + 12, top - 18, 16, 0, 7);
    c.arc(g.x + 28, top - 20, 20, 0, 7);
    c.arc(g.x + 44, top - 18, 16, 0, 7);
    c.fill();
    c.fillStyle = INK.navy;
    c.fillRect(g.x + 8, bottom + 26, 40, h);
    c.fillRect(g.x, bottom + 40, 56, 9);
    c.beginPath();
    c.arc(g.x + 28, bottom + 28, 17, Math.PI, 0);
    c.fill();
    c.fillRect(g.x + 26, bottom, 4, 14);
    c.fillStyle = INK.soft;
    for (let y = bottom + 62; y < h - GROUND - 14; y += 36) {
      c.beginPath();
      c.arc(g.x + 28, y, 6, Math.PI, 0);
      c.fill();
      c.fillRect(g.x + 22, y, 12, 9);
    }
  }
  c.fillStyle = INK.deep;
  c.fillRect(0, h - GROUND, w, GROUND);

  // The plane looks where it is going.
  c.save();
  c.translate(PLANE_X, r.y);
  c.rotate(Math.max(-0.35, Math.min(0.6, r.v / 700)));
  c.fillStyle = INK.white;
  c.strokeStyle = INK.navy;
  c.lineWidth = 2;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(-20, -4);
  c.lineTo(-27, -17);
  c.lineTo(-18, -17);
  c.lineTo(-8, -7);
  c.lineTo(12, -7);
  c.quadraticCurveTo(25, -5, 25, 1);
  c.quadraticCurveTo(22, 7, 10, 7);
  c.lineTo(-14, 7);
  c.quadraticCurveTo(-21, 4, -20, -4);
  c.fill();
  c.stroke();
  c.fillStyle = INK.deep;
  c.beginPath();
  c.moveTo(4, 1);
  c.lineTo(-10, 15);
  c.lineTo(-16, 15);
  c.lineTo(-8, 1);
  c.fill();
  for (let i = 0; i < 3; i++) c.fillRect(2 + i * 6, -4, 3, 3);
  c.restore();

  c.fillStyle = INK.navy;
  c.font = "700 26px Inter, system-ui, sans-serif";
  c.textAlign = "left";
  c.fillText(`${fmt(km(r))} km`, 16, 38);
  // How far along Jakarta to Cairo.
  const part = Math.min(1, km(r) / CAIRO);
  c.fillStyle = INK.white;
  c.fillRect(16, 50, w - 32, 6);
  c.fillStyle = INK.deep;
  c.fillRect(16, 50, (w - 32) * part, 6);
  if (km(r) >= CAIRO && km(r) < CAIRO + 900) {
    c.fillStyle = INK.navy;
    c.fillRect(50, 78, w - 100, 40);
    c.fillStyle = INK.white;
    c.textAlign = "center";
    c.font = "700 18px Inter, system-ui, sans-serif";
    c.fillText("Sampai di Kairo!", w / 2, 104);
  }
}

/** Moves one step on. Returns true when the plane touched something. */
function step(r: Round, dt: number): boolean {
  const speed = Math.min(215, 135 + r.travel / 75);
  r.time += dt;
  r.v = Math.min(480, r.v + 1050 * dt);
  r.y += r.v * dt;
  r.travel += speed * dt;
  for (const g of r.gates) g.x -= speed * dt;
  r.gates = r.gates.filter((g) => g.x > -70);
  const last = r.gates.at(-1);
  if (!last || last.x < FIELD.w + 60 - GAP_X) {
    const gap = Math.max(138, 178 - r.travel / 160);
    const room = FIELD.h - GROUND - 100 - gap;
    const mid = 75 + gap / 2 + Math.random() * (room - 25);
    r.gates.push({ x: last ? last.x + GAP_X : FIELD.w + 60, mid, gap });
  }
  if (r.y < 12) {
    r.y = 12;
    r.v = 0;
  }
  if (r.y > FIELD.h - GROUND - 10) return true;
  // The hit area is a little smaller than the drawing, so a near miss stays a miss.
  return r.gates.some(
    (g) => PLANE_X + 19 > g.x + 4 && PLANE_X - 17 < g.x + 52 && (r.y - 8 < g.mid - g.gap / 2 || r.y + 8 > g.mid + g.gap / 2 + 4),
  );
}

export function Flight({ best }: { best: number }) {
  const round = useRef<Round>(null);
  const endedAt = useRef(0);
  const [phase, setPhase] = useState<"siap" | "main" | "selesai">("siap");
  const [score, setScore] = useState(0);
  const [record, setRecord] = useState(best);
  const { result, send } = useFinish("terbang");

  const frame = useCallback(
    (c: CanvasRenderingContext2D, dt: number) => {
      const r = (round.current ??= fresh());
      const hit = dt > 0 && step(r, dt);
      draw(c, r);
      if (!hit) return;
      const final = Math.min(ARCADE.terbang.max, km(r));
      endedAt.current = performance.now();
      setScore(final);
      setRecord((b) => Math.max(b, final));
      setPhase("selesai");
      send(final);
    },
    [send],
  );
  const start = () => {
    round.current = { ...fresh(), v: -330 };
    setPhase("main");
  };
  const press = () => {
    if (phase === "main") {
      if (round.current) round.current.v = -330;
    } else if (phase === "siap" || performance.now() - endedAt.current > 700) start();
  };

  return (
    <div className="space-y-4">
      <Stage running={phase === "main"} frame={frame} onPress={press} label={phase === "main" ? "Naikkan pesawat" : "Mulai terbang"}>
        {phase === "siap" && <StageNote title="Ketuk untuk terbang" text="Tiap ketukan menaikkan pesawat. Lewati sela awan dan menara." />}
      </Stage>
      {phase === "selesai" && (
        <ResultPanel
          title={score >= CAIRO ? `Sampai di Kairo, ${fmt(score)} km!` : `Terbang ${fmt(score)} km`}
          note={
            score >= CAIRO
              ? "Mabruk! Sekarang coba rute yang sebenarnya."
              : `${fmt(CAIRO - score)} km lagi sampai Kairo. Rekormu ${fmt(record)} km.`
          }
          result={result}
          onAgain={start}
        />
      )}
    </div>
  );
}