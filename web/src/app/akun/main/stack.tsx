"use client";

import { useCallback, useRef, useState } from "react";
import { ARCADE } from "@/lib/game-data";
import { ResultPanel, useFinish } from "./result";
import { FIELD, INK, Stage, StageNote } from "./stage";

const H = 36; // height of a suitcase
const FLOOR = FIELD.h - 46;
const EXACT = 6; // this close counts as perfect

type Case = { x: number; w: number };
type Round = { pile: Case[]; now: Case; dir: 1 | -1; cam: number; off: (Case & { y: number; v: number })[]; perfect: number };

const COLORS = [INK.navy, INK.deep, INK.mid, INK.white];

const fresh = (): Round => ({
  pile: [{ x: 95, w: 170 }],
  now: { x: -60, w: 170 },
  dir: 1,
  cam: 0,
  off: [],
  perfect: 0,
});

function suitcase(c: CanvasRenderingContext2D, x: number, y: number, w: number, i: number) {
  const color = COLORS[i % COLORS.length];
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y + 1, w, H - 2, 6);
  c.fill();
  // Straps and a lock, as far as there is room for them.
  c.fillStyle = color === INK.white || color === INK.mid ? INK.navy : INK.pale;
  if (w > 46) {
    c.fillRect(x + 14, y + 1, 5, H - 2);
    c.fillRect(x + w - 19, y + 1, 5, H - 2);
  }
  if (w > 18) c.fillRect(x + w / 2 - 6, y + H / 2 - 3, 12, 6);
}

function draw(c: CanvasRenderingContext2D, r: Round) {
  const { w, h } = FIELD;
  c.fillStyle = INK.pale;
  c.fillRect(0, 0, w, h);
  c.fillStyle = INK.soft;
  c.beginPath();
  c.moveTo(150, FLOOR + r.cam);
  c.lineTo(262, FLOOR - 120 + r.cam);
  c.lineTo(374, FLOOR + r.cam);
  c.moveTo(-40, FLOOR + r.cam);
  c.lineTo(40, FLOOR - 84 + r.cam);
  c.lineTo(120, FLOOR + r.cam);
  c.fill();
  c.fillStyle = INK.deep;
  c.fillRect(0, FLOOR + r.cam, w, h);
  r.pile.forEach((s, i) => {
    const y = FLOOR - (i + 1) * H + r.cam;
    if (y < h) suitcase(c, s.x, y, s.w, i);
  });
  for (const o of r.off) suitcase(c, o.x, o.y + r.cam, o.w, r.pile.length);
  suitcase(c, r.now.x, FLOOR - (r.pile.length + 1) * H + r.cam, r.now.w, r.pile.length);
  c.fillStyle = INK.navy;
  c.textAlign = "center";
  c.font = "700 44px Inter, system-ui, sans-serif";
  c.fillText(String(r.pile.length - 1), w / 2, 56);
  if (r.perfect > 0) {
    c.font = "700 17px Inter, system-ui, sans-serif";
    c.fillText(r.perfect > 1 ? `Pas! ${r.perfect} kali berturut-turut` : "Pas!", w / 2, 82);
  }
}

function step(r: Round, dt: number) {
  const speed = Math.min(330, 150 + r.pile.length * 8);
  r.now.x += r.dir * speed * dt;
  if (r.now.x + r.now.w > FIELD.w + 30) r.dir = -1;
  if (r.now.x < -30) r.dir = 1;
  // The view climbs along once the pile is half way up.
  const want = Math.max(0, (r.pile.length - 5) * H);
  r.cam += (want - r.cam) * Math.min(1, dt * 8);
  for (const o of r.off) {
    o.v += 1400 * dt;
    o.y += o.v * dt;
  }
  r.off = r.off.filter((o) => o.y + r.cam < FIELD.h + 60);
}

/** Puts the moving case down. Returns false when it missed the pile. */
function drop(r: Round): boolean {
  const under = r.pile.at(-1)!;
  const y = FLOOR - (r.pile.length + 1) * H;
  const shift = r.now.x - under.x;
  const n = r.pile.length;
  let placed: Case;
  if (Math.abs(shift) <= EXACT) {
    r.perfect++;
    // Three in a row and the case grows back a little.
    const w = Math.min(170, under.w + (r.perfect >= 3 ? 10 : 0));
    placed = { x: under.x - (w - under.w) / 2, w };
  } else {
    r.perfect = 0;
    const left = Math.max(r.now.x, under.x);
    const right = Math.min(r.now.x + r.now.w, under.x + under.w);
    if (right - left < 4) {
      r.off.push({ ...r.now, y, v: 0 });
      return false;
    }
    placed = { x: left, w: right - left };
    const cut = r.now.w - placed.w;
    r.off.push({ x: shift > 0 ? right : r.now.x, w: cut, y, v: 0 });
  }
  r.pile.push(placed);
  r.dir = n % 2 ? -1 : 1;
  r.now = { w: placed.w, x: n % 2 ? FIELD.w - placed.w + 25 : -25 };
  return true;
}

export function Stack({ best }: { best: number }) {
  const round = useRef<Round>(null);
  const endedAt = useRef(0);
  const [phase, setPhase] = useState<"siap" | "main" | "selesai">("siap");
  const [score, setScore] = useState(0);
  const [record, setRecord] = useState(best);
  const { result, send } = useFinish("koper");

  const frame = useCallback((c: CanvasRenderingContext2D, dt: number) => {
    const r = (round.current ??= fresh());
    if (dt > 0) step(r, dt);
    draw(c, r);
  }, []);
  const start = () => {
    round.current = fresh();
    setPhase("main");
  };
  const press = () => {
    if (phase !== "main") {
      if (phase === "siap" || performance.now() - endedAt.current > 700) start();
      return;
    }
    const r = round.current;
    if (!r || (drop(r) && r.pile.length - 1 < ARCADE.koper.max)) return;
    const final = r.pile.length - 1;
    endedAt.current = performance.now();
    setScore(final);
    setRecord((b) => Math.max(b, final));
    setPhase("selesai");
    send(final);
  };

  return (
    <div className="space-y-4">
      <Stage running={phase === "main"} frame={frame} onPress={press} label={phase === "main" ? "Jatuhkan koper" : "Mulai menumpuk koper"}>
        {phase === "siap" && <StageNote title="Ketuk untuk mulai" text="Jatuhkan koper pas di atas yang di bawahnya. Yang lebih akan terpotong." />}
      </Stage>
      {phase === "selesai" && (
        <ResultPanel
          title={`${score} koper tertumpuk`}
          note={score >= record && score > 0 ? "Ini rekormu." : `Rekormu ${record} koper.`}
          result={result}
          onAgain={start}
        />
      )}
    </div>
  );
}