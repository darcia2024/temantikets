import type { ReactNode } from "react";
import type { OrderUpdateView } from "@/lib/tracking";
import { fmtDateTime } from "@/lib/time";

/**
 * Tracking timeline, newest first.
 * `showPhotos` is off on the public Lacak page: order codes are guessable, so photos
 * (faces, passports, bags) only show to the customer, their agent and the owner.
 */
export function OrderTimeline({
  updates,
  showPhotos = true,
  showVisibility = false,
  showAgentName = true,
  tone = "light",
  editor,
}: {
  updates: OrderUpdateView[];
  showPhotos?: boolean;
  showVisibility?: boolean;
  showAgentName?: boolean;
  tone?: "light" | "admin";
  /** Admin only: controls under each update. */
  editor?: (u: OrderUpdateView) => ReactNode;
}) {
  if (updates.length === 0)
    return (
      <p
        className={
          tone === "admin" ? "text-sm text-gray-500" : "text-sm text-ink/65"
        }
      >
        Belum ada kabar tracking.
      </p>
    );
  return (
    <ol className="relative space-y-4 border-l-2 border-brand-100 pl-5">
      {updates.map((u, i) => {
        const who =
          u.authorType === "owner"
            ? "Temantiket"
            : showAgentName && u.agentName
              ? /^agen\b/i.test(u.agentName)
                ? u.agentName
                : `Agen ${u.agentName}`
              : "Agen Temantiket";
        const isImage = u.file?.mime.startsWith("image/");
        return (
          <li key={u.id} className="relative">
            <span
              aria-hidden
              className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-white ${i === 0 ? "bg-brand-600" : "bg-brand-200"}`}
            />
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink/65">
              <span className="font-medium text-ink/80">{who}</span>
              <span>·</span>
              <time dateTime={u.createdAt.toISOString()}>
                {fmtDateTime(u.createdAt)}
              </time>
              {showVisibility && !u.isPublic && (
                <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-xs font-medium text-ink/70">
                  internal
                </span>
              )}
              {u.statusTo && (
                <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-brand-100">
                  langkah ditandai
                </span>
              )}
            </p>
            <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-ink">
              {u.message}
            </p>
            {showPhotos && u.file && (
              <a
                href={`/f/${u.file.shareToken}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block"
              >
                {isImage ? (
                  // eslint-disable-next-line @next/next/no-img-element -- private file route, not a static asset
                  <img
                    src={`/f/${u.file.shareToken}`}
                    alt="Foto kabar tracking"
                    loading="lazy"
                    className="max-h-48 w-auto rounded-xl ring-1 ring-ink/10"
                  />
                ) : (
                  <span className="text-sm text-brand-700 underline">
                    {u.file.filename}
                  </span>
                )}
              </a>
            )}
            {editor?.(u)}
          </li>
        );
      })}
    </ol>
  );
}
