import type { LacakResult } from "./lacak";
import type { OgScene } from "./og-links";
import { STUDENT_VISA_NAME } from "./student-visa";

/** The picture that fits the status: papers first, then the window seat, the flight, and Egypt. */
function sceneOf(r: LacakResult): OgScene {
  if (r.cancelled) return "beranda";
  if (r.kind === "student") return r.status === "selesai" ? "azhar" : "paspor";
  if (r.kind === "tiket") {
    if (r.status === "berangkat") return "berangkat";
    if (r.status === "selesai") return "beranda";
    return "tiket";
  }
  if (r.status === "otb_terbit" || r.status === "lunas") return "otb";
  return r.status === "dijemput" || r.status === "selesai" ? "beranda" : "paspor";
}

/** What a shared tracking link shows before it is opened. Service and status only, never a name or code. */
export function lacakPreview(r: LacakResult | null): {
  scene: OgScene;
  kicker?: string;
  title: string;
  note?: string;
  progress?: { done: number; total: number };
} {
  if (!r)
    return {
      scene: "beranda",
      title: "Lacak order",
      note: "Cek status pesananmu",
    };
  const total = r.steps.length;
  const done =
    r.status === "selesai"
      ? total
      : Math.min(total, r.steps.filter((s) => s.done).length + (r.steps.some((s) => s.current) ? 1 : 0));
  return {
    scene: sceneOf(r),
    kicker:
      r.kind === "tiket"
        ? `Tiket pesawat${r.route ? ` ${r.route.replace("-", " – ")}` : ""}`
        : r.kind === "student"
          ? STUDENT_VISA_NAME
          : "Visa on Arrival Mesir",
    title: r.statusLabel,
    note: r.cancelled
      ? undefined
      : done === total
        ? "Semua langkah selesai"
        : `Langkah ${done} dari ${total}`,
    progress: r.cancelled ? undefined : { done, total },
  };
}
/** Title and text under the picture of a shared tracking link. */
export function lacakShareText(r: LacakResult | null): { title: string; description: string } {
  const p = lacakPreview(r);
  return {
    title: p.progress ? `${p.title} · Lacak order Temantiket` : "Lacak order Temantiket",
    description: `${p.kicker ? `${p.kicker}. ` : ""}${p.note ?? p.title}. Buka untuk melihat status terbarunya.`,
  };
}