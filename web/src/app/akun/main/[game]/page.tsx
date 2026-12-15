import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { GAMES, type GameId } from "@/db/schema";
import { dayNo, GAME_INFO, markGuess, QUIZ_SIZE, quizFor, WORD_TRIES, wordFor } from "@/lib/game-data";
import { myGames, type PlayResult } from "@/lib/games";
import { requireMember } from "@/lib/member";
import { getSettings } from "@/lib/settings";
import { todayWib } from "@/lib/time";
import { appUrl } from "@/lib/wa";
import { Flight } from "../flight";
import { Memory } from "../memory";
import { Quiz } from "../quiz";
import { Stack } from "../stack";
import { Vocab } from "../vocab";
import { WordGame } from "../word";

type Play = Exclude<GameId, "absen">;
const isGame = (g: string): g is Play => g !== "absen" && (GAMES as readonly string[]).includes(g);

export async function generateMetadata({ params }: PageProps<"/akun/main/[game]">) {
  const { game } = await params;
  return { title: isGame(game) ? GAME_INFO[game].title : "Main" };
}

export default async function GamePage({ params }: PageProps<"/akun/main/[game]">) {
  const { game } = await params;
  if (!isGame(game)) notFound();
  const me = await requireMember();
  const { games } = await getSettings();
  if (!games.enabled) redirect("/akun");
  const mine = await myGames(me.id);
  const play = mine.today.get(game);
  const info = GAME_INFO[game];
  const day = dayNo(todayWib());
  const saved: PlayResult = { won: 0, today: mine.points, max: games.dailyMax, best: play?.best ?? 0 };
  const given = play?.state ?? [];
  // A different deal on every visit.
  const seed = me.id * 1009 + day * 17 + (play?.plays ?? 0);

  let board;
  if (game === "terbang") board = <Flight best={mine.best.get(game) ?? 0} />;
  else if (game === "koper") board = <Stack best={mine.best.get(game) ?? 0} />;
  else if (game === "kosakata") board = <Vocab seed={seed} />;
  else if (game === "memori") board = <Memory seed={seed} />;
  else if (game === "kuis") {
    const quiz = quizFor(me.id, day);
    board = (
      <Quiz
        // The answers stay on the server until a question has been answered.
        items={quiz.map(({ q, options }) => ({ q, options }))}
        done={Math.min(given.length, QUIZ_SIZE)}
        right={play?.best ?? 0}
        saved={saved}
      />
    );
  } else {
    const word = wordFor(day);
    board = (
      <WordGame
        before={given.map((w) => ({ word: w, marks: markGuess(w, word) }))}
        answer={given.includes(word) || given.length >= WORD_TRIES ? word : null}
        saved={saved}
        shareUrl={appUrl()}
      />
    );
  }

  return (
    <div data-game className={game === "memori" ? "" : "mx-auto max-w-2xl"}>
      <Link href="/akun/main" className="-mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700">
        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden>
          <path d="M12.5 4.5 7 10l5.5 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Semua permainan
      </Link>
      <h1 className="text-xl font-bold leading-tight tracking-[-0.022em] sm:text-3xl">{info.title}</h1>
      <p className="mb-5 mt-1 text-sm text-ink/75 sm:text-base">
        {info.blurb}
        {games.dailyMax > 0 && (play?.points ? " Poin hari ini sudah masuk." : ` ${info.goal}${info.points === 1 ? " untuk dapat 1 poin" : game === "kata" ? " untuk dapat 2 poin" : ""}.`)}
      </p>
      {board}
    </div>
  );
}