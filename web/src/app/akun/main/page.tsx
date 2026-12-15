import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SectionHeading } from "@/components/public-shell";
import { SubmitButton } from "@/components/submit-button";
import type { GameId } from "@/db/schema";
import {
  ALBUM,
  checkInPoints,
  dayNo,
  GAME_INFO,
  QUIZ_SIZE,
  streakOf,
  WORD_TRIES,
  wordFor,
  ymdOf,
} from "@/lib/game-data";
import { checkInDays, myGames, weekBoard } from "@/lib/games";
import { requireMember } from "@/lib/member";
import { photos } from "@/lib/photos";
import { getSettings } from "@/lib/settings";
import { todayWib } from "@/lib/time";
import { checkInToday } from "./actions";
import { GameArt } from "./parts";

export const metadata = { title: "Main" };

type Play = Exclude<GameId, "absen">;
const LIST: Play[] = ["kata", "kuis", "koper", "kosakata", "memori"];
const num = (n: number) => n.toLocaleString("id-ID");

export default async function PlayPage() {
  const me = await requireMember();
  const { games } = await getSettings();
  if (!games.enabled) redirect("/akun");
  const today = todayWib();
  const [mine, days, flight, stack] = await Promise.all([
    myGames(me.id),
    checkInDays(me.id),
    weekBoard("terbang", me.id),
    weekBoard("koper", me.id),
  ]);
  const streak = streakOf(days, today);
  const here = days.includes(today);
  // The running week of seven: what is stamped, and what is still to come.
  const inWeek = here ? ((streak - 1) % 7) + 1 : streak % 7;
  const firstDay = dayNo(today) - (here ? inWeek - 1 : inWeek);
  const next = ALBUM.find((a) => a.days > days.length);

  /** What to say about a game today. */
  const status = (g: Play): string => {
    const p = mine.today.get(g);
    const info = GAME_INFO[g];
    const daily = g === "kata" || g === "kuis";
    if (p && daily) {
      const given = p.state ?? [];
      if (g === "kuis")
        return given.length >= QUIZ_SIZE ? `Selesai, ${p.best} dari ${QUIZ_SIZE} benar` : `Lanjut soal ${given.length + 1}`;
      if (given.includes(wordFor(dayNo(today)))) return `Ketemu di percobaan ke-${given.length}`;
      return given.length >= WORD_TRIES ? "Selesai, besok coba lagi" : `Sisa ${WORD_TRIES - given.length} percobaan`;
    }
    if (p?.points) return "Poin hari ini sudah masuk";
    return games.dailyMax > 0 ? `${info.goal}${g === "kuis" ? "" : `, dapat ${info.points} poin`}` : info.blurb;
  };

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <h1 className="text-xl font-bold tracking-[-0.022em] sm:text-3xl">Main</h1>
        {games.dailyMax > 0 && (
          <p className="text-sm text-ink/75">
            Hari ini <strong className="text-ink">{mine.points} dari {games.dailyMax} poin</strong>
          </p>
        )}
      </div>

      <section className="mt-4 rounded-xl bg-brand-200 p-4 text-navy sm:p-6" aria-labelledby="absen">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="absen" className="text-lg font-bold leading-tight sm:text-xl">
              {here ? (streak > 1 ? `Sudah absen, ${streak} hari berturut-turut` : "Sudah absen hari ini") : streak ? `Absen hari ke-${streak + 1}` : "Absen hari ini"}
            </h2>
            <p className="mt-0.5 text-sm">
              {games.dailyMax === 0
                ? "Absen membuka foto baru di album."
                : here
                  ? "Besok datang lagi supaya tidak mulai dari awal."
                  : `Dapat ${checkInPoints(streak + 1)} poin. Hari ketujuh dapat ${checkInPoints(7)} poin.`}
            </p>
          </div>
          {!here && (
            <form action={checkInToday} className="max-sm:w-full">
              <SubmitButton className="!bg-navy !text-white hover:!bg-brand-900 max-sm:w-full">Absen sekarang</SubmitButton>
            </form>
          )}
        </div>
        <ol className="mt-4 grid grid-cols-7 gap-1.5 sm:max-w-lg sm:gap-3">
          {Array.from({ length: 7 }, (_, i) => {
            const ymd = ymdOf(firstDay + i);
            const done = i < inWeek;
            const now = ymd === today;
            const label = new Intl.DateTimeFormat("id-ID", { weekday: "short", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
            return (
              <li key={i} className="text-center">
                <span
                  className={`mx-auto grid aspect-square w-full max-w-12 place-items-center rounded-full text-sm font-bold ${
                    done ? "bg-navy text-white" : now ? "bg-white ring-2 ring-navy" : "bg-white/60"
                  }`}
                >
                  {done ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="m5 12 4.5 4.5L19 7" />
                    </svg>
                  ) : games.dailyMax > 0 ? (
                    `+${checkInPoints(i + 1)}`
                  ) : (
                    i + 1
                  )}
                </span>
                <span className={`mt-1 block text-xs ${now ? "font-bold" : ""}`}>
                  {label}
                  <span className="sr-only">{done ? ", sudah absen" : now ? ", hari ini" : ""}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="mt-8 grid gap-x-14 gap-y-8 sm:mt-12 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <section className="min-w-0" aria-labelledby="permainan">
          <h2 id="permainan" className="mb-3 text-lg font-bold tracking-[-0.022em] sm:text-2xl">
            Pilih permainan
          </h2>
          <Link href="/akun/main/terbang" className="group relative isolate block overflow-hidden rounded-xl bg-ocean text-white">
            <svg viewBox="0 0 600 220" preserveAspectRatio="xMaxYMax slice" aria-hidden className="absolute inset-0 -z-10 h-full w-full">
              <path d="m376 220 56-62 56 62Z" fill="#075a8c" />
              <path d="m424 220 92-104 92 104Z" fill="#0a1f44" />
              <path d="M552 100h66a15 15 0 0 0-5-29 23 23 0 0 0-42-5 17 17 0 0 0-19 34Z" fill="#7ccbfb" />
              <path d="m490 98 60-24-19 47-12-16Z" fill="#fff" className="transition-transform duration-500 group-hover:translate-x-4 group-hover:-translate-y-2 motion-reduce:transition-none" />
            </svg>
            <span className="block max-w-[66%] p-4 pb-5 sm:max-w-[50%] sm:p-7 sm:pb-9">
              <span className="block text-xl font-bold leading-tight tracking-[-0.022em] sm:text-3xl">{GAME_INFO.terbang.title}</span>
              <span className="mt-1.5 block text-sm text-white/95">{GAME_INFO.terbang.blurb}</span>
              <span className="mt-3 inline-flex min-h-11 items-center rounded-full bg-brand-300 px-5 text-sm font-semibold text-navy group-hover:bg-brand-200">
                {mine.best.get("terbang") ? `Rekormu ${num(mine.best.get("terbang")!)} km` : "Mulai terbang"}
              </span>
            </span>
          </Link>
          <ul className="mt-2 divide-y divide-ink/15">
            {LIST.map((g) => (
              <li key={g}>
                <Link href={`/akun/main/${g}`} className="group flex items-center gap-4 py-3.5 sm:py-4">
                  <span className="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-brand-100 transition-colors group-hover:bg-brand-200 sm:h-20 sm:w-20">
                    <GameArt game={g} className="h-10 w-10 sm:h-12 sm:w-12" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold leading-tight sm:text-lg">{GAME_INFO[g].title}</span>
                    <span className="mt-0.5 block text-sm text-ink/75">{status(g)}</span>
                  </span>
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden className="shrink-0 text-brand-700">
                    <path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <aside className="space-y-8">
          <section>
            <h2 className="text-lg font-bold tracking-[-0.022em] sm:text-xl">Papan skor minggu ini</h2>
            <p className="text-sm text-ink/70">Mulai lagi tiap Senin.</p>
            {(
              [
                ["terbang", flight],
                ["koper", stack],
              ] as const
            ).map(([g, rows]) => (
              <div key={g} className="mt-4">
                <h3 className="text-sm font-semibold">{GAME_INFO[g].title}</h3>
                {rows.length === 0 ? (
                  <p className="mt-1 text-sm text-ink/70">Belum ada skor. Jadi yang pertama.</p>
                ) : (
                  <ol className="mt-1">
                    {rows.map((r, i) => (
                      <li
                        key={i}
                        className={`flex items-baseline justify-between gap-3 py-1.5 text-sm ${r.me ? "-mx-3 rounded-lg bg-brand-100 px-3 font-bold" : ""}`}
                      >
                        <span className="truncate">
                          {i + 1}. {r.name}
                          {r.me && " (kamu)"}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {num(r.best)} {GAME_INFO[g].unit}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            ))}
          </section>
        </aside>
      </div>

      <SectionHeading>Album perjalanan</SectionHeading>
      <p className="-mt-1 mb-4 text-sm text-ink/75 sm:-mt-2">
        {next
          ? `${ALBUM.filter((a) => days.length >= a.days).length} dari ${ALBUM.length} foto terbuka. Rajin absen supaya albumnya lengkap.`
          : "Semua foto sudah terbuka. Sampai ketemu di Kairo!"}
      </p>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-x-5 lg:grid-cols-4">
        {ALBUM.filter((a) => days.length >= a.days || a === next).map((a) => {
          const open = days.length >= a.days;
          const p = photos[a.photo];
          return (
            <li key={a.photo}>
              {open ? (
                <>
                  <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-brand-100">
                    <Image src={p.src} alt={p.alt} fill sizes="(min-width:1024px) 270px, (min-width:640px) 33vw, 50vw" className="object-cover" />
                  </div>
                  <p className="mt-2 font-semibold leading-tight">{a.title}</p>
                  <p className="mt-0.5 text-sm text-ink/75">{a.text}</p>
                  <p className="mt-1 text-xs text-ink/65">
                    Foto:{" "}
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                      {p.by}
                    </a>
                  </p>
                </>
              ) : (
                <>
                  <div className="grid aspect-[4/3] place-items-center rounded-lg bg-brand-100 text-brand-800">
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
                    </svg>
                  </div>
                  <p className="mt-2 font-semibold leading-tight">Foto berikutnya</p>
                  <p className="mt-0.5 text-sm text-ink/75">{a.days - days.length} kali absen lagi</p>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}