import type { LacakResult } from "./lacak";
import type { OgPhoto } from "./og-links";
import { STUDENT_VISA_NAME } from "./student-visa";

/** What a shared tracking link shows before it is opened. Service and status only, never a name or code. */
export function lacakPreview(r: LacakResult | null): {
  photo: OgPhoto;
  kicker?: string;
  title: string;
  note?: string;
  progress?: { done: number; total: number };
} {
  if (!r)
    return {
      photo: "voa",
      title: "Lacak order",
      note: "Cek status pesananmu",
    };
  const total = r.steps.length;
  const done =
    r.status === "selesai"
      ? total
      : Math.min(total, r.steps.filter((s) => s.done).length + (r.steps.some((s) => s.current) ? 1 : 0));
  return {
    photo: r.kind,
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