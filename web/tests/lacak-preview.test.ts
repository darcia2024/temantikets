import { describe, expect, it } from "vitest";
import type { LacakResult } from "@/lib/lacak";
import { lacakPreview } from "@/lib/lacak-preview";

const order = (status: string, at: number, over: Partial<LacakResult> = {}) =>
  ({
    kind: "voa",
    code: "VOA-DES26-003-R4XA",
    holder: "Nama Customer",
    people: ["Nama Penumpang"],
    status,
    statusLabel: "OK to Board terbit",
    cancelled: false,
    route: null,
    steps: Array.from({ length: 7 }, (_, i) => ({ key: `s${i}`, label: "", done: i < at, current: i === at })),
    ...over,
  }) as LacakResult;

describe("lacakPreview", () => {
  it("shows the service, status and step", () => {
    const p = lacakPreview(order("otb_terbit", 3));
    expect(p).toMatchObject({ title: "OK to Board terbit", note: "Langkah 4 dari 7", progress: { done: 4, total: 7 } });
  });
  it("never holds a name or the order code", () => {
    const text = JSON.stringify(lacakPreview(order("otb_terbit", 3)));
    expect(text).not.toMatch(/Nama|VOA-DES26/);
  });
  it("fills the bar when finished and drops it when cancelled", () => {
    expect(lacakPreview(order("selesai", 6)).progress).toEqual({ done: 7, total: 7 });
    expect(lacakPreview(order("batal", -1, { cancelled: true })).progress).toBeUndefined();
  });
  it("picks the picture that fits the status", () => {
    const scene = (status: string, over: Partial<LacakResult> = {}) =>
      lacakPreview(order(status, 1, over)).scene;
    expect(scene("dokumen")).toBe("paspor");
    expect(scene("otb_terbit")).toBe("otb");
    expect(scene("selesai")).toBe("beranda");
    expect(scene("issued", { kind: "tiket", route: "CGK-CAI" })).toBe("tiket");
    expect(scene("berangkat", { kind: "tiket", route: "CGK-CAI" })).toBe("berangkat");
    expect(scene("selesai", { kind: "student" })).toBe("azhar");
  });
  it("has a plain card for an unknown code", () => {
    expect(lacakPreview(null).title).toBe("Lacak order");
  });
});