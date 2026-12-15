"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** The field both arcade games are drawn on; the canvas scales it to the screen. */
export const FIELD = { w: 360, h: 480 };
export const INK = { navy: "#0a1f44", deep: "#0369a1", mid: "#38b2f5", soft: "#7ccbfb", pale: "#bae2fd", mist: "#e0f0fe", white: "#fff" };

/**
 * One canvas that is also one button: press anywhere (or space, or enter) to play.
 * `frame` moves the game on by `dt` seconds and draws it; with dt 0 it only draws.
 */
export function Stage({
  running,
  frame,
  onPress,
  label,
  children,
}: {
  running: boolean;
  frame: (ctx: CanvasRenderingContext2D, dt: number) => void;
  onPress: () => void;
  label: string;
  children?: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const draw = (dt: number) => {
      const scale = el.width / FIELD.w;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      frame(ctx, dt);
    };
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(el.clientWidth * dpr);
      if (w && el.width !== w) {
        el.width = w;
        el.height = Math.round((w * FIELD.h) / FIELD.w);
      }
      draw(0);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    fit();
    let id = 0;
    let last = 0;
    const loop = (now: number) => {
      // A paused tab comes back where it was instead of jumping ahead.
      draw(last ? Math.min(0.034, (now - last) / 1000) : 0);
      last = now;
      id = requestAnimationFrame(loop);
    };
    if (running) {
      el.scrollIntoView({ block: "nearest" });
      id = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(id);
      watch.disconnect();
    };
  }, [running, frame]);

  return (
    <div className="relative mx-auto w-full max-w-[min(26rem,calc((100dvh-9rem)*0.75))] overflow-hidden rounded-xl">
      <button
        type="button"
        aria-label={label}
        onPointerDown={(e) => {
          if (e.button === 0) onPress();
        }}
        onKeyDown={(e) => {
          if (e.key !== " " && e.key !== "Enter") return;
          e.preventDefault();
          if (!e.repeat) onPress();
        }}
        onContextMenu={(e) => e.preventDefault()}
        className={`block w-full select-none ${running ? "touch-none" : "touch-manipulation"}`}
      >
        <canvas ref={canvas} className="block aspect-[3/4] w-full" />
      </button>
      {children}
    </div>
  );
}

/** Short text over the field before a round. Taps go through to the field. */
export function StageNote({ title, text }: { title: string; text: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-[16%] px-6 text-center text-navy">
      <p className="mx-auto max-w-72 rounded-xl bg-white px-4 py-3">
        <span className="block text-lg font-bold leading-tight">{title}</span>
        <span className="mt-0.5 block text-sm">{text}</span>
      </p>
    </div>
  );
}