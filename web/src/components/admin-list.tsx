import Link from "next/link";
import type { ReactNode } from "react";
import type { OrderLine } from "@/lib/ledger";
import { fmtMoney } from "@/lib/money";
import { TZ_WIB } from "@/lib/time";

// The owner's work lists read like a departure board: the date leads, then who, how far
// along the order is with the next thing to do, then the money.

const DAY = 86_400_000;

/** Day, month and weekday of a flight, big enough to scan down the list. */
export function DateBlock({ date, tz = TZ_WIB }: { date: Date | null; tz?: string }) {
  if (!date)
    return (
      <span className="block text-center text-xs leading-tight text-ink/60">
        Tanggal belum ada
      </span>
    );
  const part = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("id-ID", { timeZone: tz, ...o }).format(date);
  return (
    <span className="block text-center leading-none">
      <span className="block text-xs text-ink/65">{part({ weekday: "short" })}</span>
      <span className="my-0.5 block text-[1.75rem] font-bold tracking-tight tabular-nums">
        {part({ day: "numeric" })}
      </span>
      <span className="block text-xs font-semibold">{part({ month: "short" })}</span>
    </span>
  );
}

/** Round initials for people. */
export function Monogram({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const letters = name
    .replace(/\(.*?\)/g, "")
    .trim()
    .split(/\s+/)
    .filter((w) => !/^(bin|binti|al)$/i.test(w))
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full bg-brand-100 font-semibold text-brand-800 ${size === "lg" ? "h-14 w-14 text-lg" : "h-11 w-11 text-sm"}`}
    >
      {letters || "?"}
    </span>
  );
}

const IATA: Record<string, string> = {
  etihad: "EY",
  emirates: "EK",
  egyptair: "MS",
  flyadeal: "F3",
  saudia: "SV",
  "qatar airways": "QR",
  "turkish airlines": "TK",
  "oman air": "WY",
};

/** The airline's logo when we know it, its name otherwise. */
export function AirlineMark({ name }: { name: string | null }) {
  if (!name) return <span className="text-sm text-ink/60">Maskapai belum ada</span>;
  const code = IATA[name.trim().toLowerCase()];
  if (!code) return <span className="text-sm font-medium">{name}</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- external logo service
    <img
      src={`https://pics.avs.io/240/80/${code}.png`}
      alt={name}
      width={240}
      height={80}
      loading="lazy"
      className="h-8 w-auto object-contain"
    />
  );
}

/** "Proses OK to Board" reads "proses OK to Board" after a comma; "OTB terbit" keeps its capitals. */
const midSentence = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** Where an order stands and what to do next. */
export function MiniSteps({
  steps,
  current,
  label,
  todo,
}: {
  steps: readonly string[];
  current: string;
  label: string;
  todo?: string;
}) {
  const at = steps.indexOf(current);
  const finished = current === "selesai";
  if (at < 0)
    return (
      <>
        <span className="block text-sm font-semibold">{label}</span>
        {todo && <span className="block text-xs text-ink/65">{todo}</span>}
      </>
    );
  return (
    <>
      <span className="flex items-baseline justify-between gap-2 text-sm">
        <span className="min-w-0 lg:truncate">
          <span className="font-semibold">{label}</span>
          {/* On a phone the next step shares the line, so a row stays short. */}
          {todo && <span className="text-ink/70 lg:hidden">, {midSentence(todo)}</span>}
        </span>
        <span className="text-xs tabular-nums text-ink/60">
          {at + 1}/{steps.length}
        </span>
      </span>
      <span aria-hidden className="my-1.5 flex gap-[3px]">
        {steps.map((s, i) => (
          <span
            key={s}
            className={`h-1.5 flex-1 rounded-full ${
              finished || i < at ? "bg-brand-700" : i === at ? "bg-brand-400" : "bg-ink/10"
            }`}
          />
        ))}
      </span>
      {todo && <span className="hidden truncate text-xs text-ink/70 lg:block">{todo}</span>}
    </>
  );
}

/** What is left to pay on an order, in words. */
export function moneyNote(l: OrderLine | undefined) {
  if (!l || l.status === "batal") return undefined;
  if (l.total == null) return "Harga belum diisi";
  if (l.over) return `Lebih ${fmtMoney(l.over, l.currency)}`;
  if (!l.due) return "Lunas";
  return l.paid ? `Sisa ${fmtMoney(l.due, l.currency)}` : "Belum dibayar";
}

/** One order. The whole row opens it; anything in `extra` stays clickable on its own. */
export function OrderRow({
  href,
  lead,
  title,
  sub,
  alert,
  progress,
  extra,
  extraOnPhone = true,
  money,
  note,
}: {
  href: string;
  lead: ReactNode;
  title: string;
  sub: ReactNode;
  /** Something that cannot wait. */
  alert?: string;
  progress: ReactNode;
  extra?: ReactNode;
  /** False when a phone can do without it. */
  extraOnPhone?: boolean;
  money: string;
  note?: string;
}) {
  return (
    <li
      className={`relative grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-start gap-x-3.5 gap-y-2 py-4 transition-colors lg:-mx-3 lg:isolate lg:items-center lg:gap-y-3 lg:px-3 lg:gap-x-6 lg:before:absolute lg:before:inset-x-0 lg:before:inset-y-1 lg:before:-z-10 lg:before:rounded-2xl lg:hover:bg-transparent lg:hover:before:bg-brand-50 ${
        extra
          ? "lg:grid-cols-[3.5rem_minmax(0,1.15fr)_minmax(0,1fr)_7.5rem] xl:grid-cols-[3.5rem_minmax(0,1.15fr)_minmax(0,1fr)_8rem_7.5rem]"
          : "lg:grid-cols-[3.5rem_minmax(0,1.15fr)_minmax(0,1fr)_8.5rem]"
      }`}
    >
      <div className="self-start lg:self-center">{lead}</div>
      <div className="min-w-0">
        <p className="text-base font-semibold leading-snug lg:truncate lg:leading-normal">
          <Link href={href} className="after:absolute after:inset-0">
            {title}
          </Link>
        </p>
        <div className="text-sm text-ink/70 lg:truncate">{sub}</div>
        {alert && <p className="hidden truncate text-sm font-semibold text-brand-700 lg:block">{alert}</p>}
      </div>
      <div className="self-start text-right lg:order-last lg:self-center">
        <p className="text-base font-bold leading-snug tabular-nums lg:text-[length:inherit] lg:leading-[inherit]">{money}</p>
        {note && <p className="text-xs tabular-nums text-ink/65">{note}</p>}
      </div>
      <div className="col-span-2 col-start-2 min-w-0 lg:col-span-1 lg:col-start-auto">
        {alert && <p className="mb-1 text-sm font-semibold text-brand-700 lg:hidden">{alert}</p>}
        {progress}
      </div>
      {extra && (
        <div className={`col-span-2 col-start-2 min-w-0 lg:hidden xl:col-span-1 xl:col-start-auto xl:block ${extraOnPhone ? "" : "hidden"}`}>
          {extra}
        </div>
      )}
    </li>
  );
}

/** A titled stretch of the list. */
export function RowGroup({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <section className="mb-8 last:mb-0">
      <h2 className="flex items-baseline gap-2 text-lg font-bold">
        {title}
        {count != null && (
          <span className="text-sm font-medium tabular-nums text-ink/60">{count}</span>
        )}
      </h2>
      <ul className="mt-1 divide-y divide-ink/10">{children}</ul>
    </section>
  );
}

/** Splits rows by how soon they fly. Closed orders are split by month instead. */
export function groupByDate<T>(
  rows: T[],
  at: (r: T) => Date | null,
  { closed = false, late, now = new Date() }: { closed?: boolean; late: string; now?: Date },
): { title: string; rows: T[] }[] {
  const groups = new Map<string, T[]>();
  const put = (k: string, r: T) => groups.set(k, [...(groups.get(k) ?? []), r]);
  if (closed) {
    const month = new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
      timeZone: TZ_WIB,
    });
    for (const r of rows) {
      const d = at(r);
      put(d ? month.format(d) : "Tanggal belum ada", r);
    }
    return [...groups].map(([title, rows]) => ({ title, rows }));
  }
  const order = [late, "7 hari ke depan", "30 hari ke depan", "Setelah itu", "Tanggal belum ada"];
  for (const r of rows) {
    const d = at(r);
    const left = d ? d.getTime() - now.getTime() : 0;
    put(
      !d
        ? order[4]
        : left < 0
          ? order[0]
          : left < 7 * DAY
            ? order[1]
            : left < 30 * DAY
              ? order[2]
              : order[3],
      r,
    );
  }
  return order
    .filter((k) => groups.has(k))
    .map((title) => ({ title, rows: groups.get(title)! }));
}

export type Stage = { key: string; label: string; count: number };

/** How many orders sit at each step. Pick one to see only those. */
export function StageRail({
  title,
  stages,
  active,
  base,
}: {
  title: string;
  stages: Stage[];
  active: string | null;
  base: string;
}) {
  const most = Math.max(1, ...stages.map((s) => s.count));
  return (
    <nav aria-label={title} className="xl:rounded-3xl xl:bg-brand-50 xl:p-6">
      <h2 className="mb-2 hidden text-lg font-bold xl:block">{title}</h2>
      <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 xl:block xl:overflow-visible">
        {stages.map((s) => {
          const on = s.key === active;
          return (
            <li key={s.key} className="shrink-0">
              <Link
                href={on ? base : `${base}?tahap=${s.key}`}
                aria-current={on ? "true" : undefined}
                className={`flex min-h-11 items-center rounded-full px-4 py-2 text-sm xl:block xl:min-h-0 transition-colors xl:-mx-3 xl:rounded-xl xl:px-3 ${
                  on ? "bg-brand-300 text-navy" : "bg-brand-50 hover:bg-brand-100 xl:bg-transparent"
                }`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className={s.count || on ? "font-medium" : "text-ink/60"}>{s.label}</span>
                  <span className={`tabular-nums ${s.count ? "font-bold" : "text-ink/60"}`}>
                    {s.count}
                  </span>
                </span>
                <span aria-hidden className={`mt-1.5 hidden h-1.5 rounded-full xl:block ${on ? "bg-white/60" : "bg-ink/[0.07]"}`}>
                  <span
                    className={`block h-full rounded-full ${on ? "bg-ocean" : "bg-brand-500"}`}
                    style={{ width: `${(s.count / most) * 100}%` }}
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {active && (
        <Link
          href={base}
          className="mt-2 hidden text-sm font-semibold text-brand-700 underline underline-offset-4 xl:inline-block"
        >
          Tampilkan semua
        </Link>
      )}
    </nav>
  );
}

/** A list with its rail: above it on small screens, beside it on wide ones. */
export function ListWithRail({ rail, children }: { rail: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-4 grid gap-6 xl:mt-7 xl:grid-cols-[minmax(0,1fr)_17rem] xl:gap-10">
      <aside className="min-w-0 xl:order-last">
        <div className="xl:sticky xl:top-20">{rail}</div>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** The one panel on an order's page: what to do now. */
export function NextStep({
  title = "Langkah berikutnya",
  hint,
  children,
}: {
  title?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="next-step rounded-2xl !bg-brand-100 !p-4 text-navy lg:rounded-3xl lg:!p-6 max-lg:[&_.btn-primary]:!bg-navy max-lg:[&_.btn-primary]:!text-white">
      <h2 className="text-sm font-medium">{title}</h2>
      {hint && <p className="mt-0.5 text-xl font-bold leading-snug">{hint}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}

/** An order's page: the work on the left, facts and money on the right. */
export function DetailColumns({ main, side }: { main: ReactNode; side: ReactNode }) {
  const col = "min-w-0 [&>h2:first-child]:mt-0 [&>section:first-child]:border-t-0 [&>section:first-child]:pt-0";
  return (
    <div className="wide grid gap-x-10 gap-y-9 xl:grid-cols-[minmax(0,1fr)_26rem] xl:items-start">
      <div className={col}>{main}</div>
      <div className={`${col} xl:rounded-3xl xl:bg-brand-50 xl:p-6`}>{side}</div>
    </div>
  );
}
