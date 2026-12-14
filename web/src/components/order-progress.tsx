import type { PayPlan } from "@/db/schema";

/** Short step names for all three services, by status key. */
export const STEP_SHORT: Record<string, string> = {
  konfirmasi: "Dipesan",
  dokumen: "Dokumen",
  dp: "DP masuk",
  otb_terbit: "OTB terbit",
  lunas: "Lunas",
  dijemput: "Dijemput",
  berkas: "Berkas",
  hold: "Dipesan",
  dibayar: "Dibayar",
  diproses: "Diproses",
  visa_jadi: "Visa jadi",
  dikirim: "Dikirim",
  issued: "Issued",
  berangkat: "Berangkat",
  selesai: "Selesai",
};

export const shortSteps = (keys: readonly string[]) =>
  keys.map((key) => ({ key, label: STEP_SHORT[key] ?? key }));

/** VOA orders that are paid at the end have no deposit step. */
export const voaShortSteps = (keys: readonly string[], plan: PayPlan) =>
  shortSteps(keys).map((s) =>
    s.key === "dp" && plan === "akhir" ? { ...s, label: "Diproses" } : s,
  );

/** Where the order stands: a segmented bar, with every step named from tablet up. */
export function OrderProgress({
  steps,
  current,
  finished = false,
  onDark = false,
  className = "mt-4",
}: {
  steps: { key: string; label: string }[];
  current: string;
  finished?: boolean;
  /** On the blue header. */
  onDark?: boolean;
  className?: string;
}) {
  const found = steps.findIndex((x) => x.key === current);
  const at = finished ? steps.length : Math.max(0, found);
  const bar = onDark
    ? { done: "bg-white", now: "bg-brand-300", next: "bg-white/20" }
    : { done: "bg-ocean", now: "bg-brand-400", next: "bg-ink/10" };
  const text = onDark
    ? { done: "text-white/90", now: "font-bold text-white", next: "text-white/70" }
    : { done: "text-ink/80", now: "font-bold", next: "text-ink/50" };
  const state = (i: number) => (i < at ? "done" : i === at ? "now" : "next");
  return (
    <div className={className}>
      <p className="text-sm font-semibold sm:sr-only">
        {finished
          ? `Semua ${steps.length} langkah selesai`
          : `Langkah ${at + 1} dari ${steps.length}: ${steps[at]?.label ?? ""}`}
      </p>
      <ol className="mt-1.5 flex gap-1 sm:mt-0 sm:gap-1.5">
        {steps.map((x, i) => (
          <li
            key={x.key}
            aria-current={i === at ? "step" : undefined}
            className="min-w-0 flex-1"
          >
            <span className={`block h-1.5 rounded-full ${bar[state(i)]}`} />
            <span className={`mt-1.5 hidden text-xs sm:block ${text[state(i)]}`}>
              {x.label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
