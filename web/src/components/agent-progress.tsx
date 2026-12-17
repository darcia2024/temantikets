import { PROGRESS_STAGES, type OrderProgress, type ProgressStage } from "@/lib/tracking";

/** One shade per broad stage, light to dark as the order moves along (one hue, so it reads as "further"). */
const STAGE_FILL: Record<ProgressStage, string> = {
  Persiapan: "bg-brand-300",
  Diproses: "bg-brand-500",
  "Siap jalan": "bg-brand-700",
  Selesai: "bg-brand-900",
};

/** Segmented bar: done steps dark, the current one brighter, the rest a pale track. */
export function ProgressBar({ progress, label = true }: { progress: OrderProgress; label?: boolean }) {
  const { steps, index } = progress;
  const done = index === steps.length - 1;
  return (
    <div>
      <div
        role="img"
        aria-label={`Langkah ${index + 1} dari ${steps.length}: ${steps[index]}`}
        className="flex gap-0.5"
      >
        {steps.map((s, i) => (
          <span
            key={s}
            title={s}
            className={`h-2 flex-1 first:rounded-l-full last:rounded-r-full ${
              i < index || done ? "bg-brand-900" : i === index ? "bg-brand-500" : "bg-brand-100"
            }`}
          />
        ))}
      </div>
      {label && (
        <p className="mt-1.5 text-xs text-ink/65">
          <span className="font-semibold text-ink">{steps[index]}</span> · langkah {index + 1} dari{" "}
          {steps.length}
        </p>
      )}
    </div>
  );
}

/** Every step with its name: a vertical list on phones, a row on wider screens. */
export function ProgressSteps({ progress }: { progress: OrderProgress }) {
  const { steps, index } = progress;
  const done = index === steps.length - 1;
  return (
    <ol className="grid gap-0 sm:flex sm:gap-1">
      {steps.map((s, i) => {
        const state = i < index || done ? "done" : i === index ? "now" : "next";
        return (
          <li key={s} className="flex items-center gap-3 sm:flex-1 sm:flex-col sm:items-stretch sm:gap-2">
            <span
              className={`relative flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums sm:hidden ${
                state === "done"
                  ? "bg-brand-900 text-white"
                  : state === "now"
                    ? "bg-brand-500 text-white"
                    : "bg-brand-100 text-ink/60"
              }`}
            >
              {state === "done" ? "✓" : i + 1}
            </span>
            <span
              aria-hidden
              className={`hidden h-2 rounded-full sm:block ${
                state === "done" ? "bg-brand-900" : state === "now" ? "bg-brand-500" : "bg-brand-100"
              }`}
            />
            <span
              className={`py-1.5 text-sm sm:py-0 sm:text-xs ${
                state === "now" ? "font-bold text-ink" : state === "done" ? "text-ink/80" : "text-ink/55"
              }`}
            >
              {s}
              {state === "now" && !done && <span className="font-normal text-brand-700"> · sekarang</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** How many orders sit in each broad stage, as one stacked bar with a legend underneath. */
export function PipelineChart({ counts }: { counts: Record<ProgressStage, number> }) {
  const total = PROGRESS_STAGES.reduce((s, k) => s + counts[k], 0);
  if (!total) return null;
  return (
    <figure>
      <div
        role="img"
        aria-label={PROGRESS_STAGES.map((k) => `${k} ${counts[k]}`).join(", ")}
        className="flex h-4 gap-0.5 overflow-hidden rounded-full"
      >
        {PROGRESS_STAGES.filter((k) => counts[k] > 0).map((k) => (
          <span
            key={k}
            title={`${k}: ${counts[k]} order`}
            style={{ flexGrow: counts[k] }}
            className={`${STAGE_FILL[k]} pipeline-grow basis-0`}
          />
        ))}
      </div>
      <figcaption className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        {PROGRESS_STAGES.map((k) => (
          <span key={k} className="flex items-center gap-2 text-sm">
            <span aria-hidden className={`size-3 shrink-0 rounded-sm ${STAGE_FILL[k]}`} />
            <span className="text-ink/70">{k}</span>
            <span className="ml-auto font-bold tabular-nums sm:ml-0">{counts[k]}</span>
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
