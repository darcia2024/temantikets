"use server";

import { revalidatePath } from "next/cache";
import { ARCADE, dayNo, markGuess, quizFor, quizPoints, QUIZ_SIZE, WORD_TRIES, wordFor, type ArcadeId, type Mark } from "@/lib/game-data";
import { checkIn, playTurn, type PlayResult } from "@/lib/games";
import { requireMember } from "@/lib/member";
import { getSettings } from "@/lib/settings";
import { todayWib } from "@/lib/time";

async function player() {
  const me = await requireMember();
  const { games } = await getSettings();
  return games.enabled ? me : null;
}

export async function checkInToday(): Promise<void> {
  const me = await player();
  if (!me) return;
  await checkIn(me.id);
  revalidatePath("/akun", "layout");
}

/** The score of a game played on the phone. Out of range is ignored. */
export async function finishGame(game: ArcadeId, score: number): Promise<PlayResult | null> {
  const me = await player();
  const rule = Object.hasOwn(ARCADE, game) ? ARCADE[game] : null;
  if (!me || !rule || !Number.isInteger(score) || score < 0 || score > rule.max) return null;
  const result = await playTurn(me.id, game, () => ({ score, reward: score >= rule.need ? 1 : 0 }));
  revalidatePath("/akun/main");
  return result;
}

export type AnswerResult = { right: boolean; answer: number; fact: string; result: PlayResult | null };

/** One answer of today's quiz. Only the next open question counts, so answers cannot be redone. */
export async function answerQuiz(index: number, choice: number): Promise<AnswerResult | null> {
  const me = await player();
  if (!me || !Number.isInteger(index) || !Number.isInteger(choice) || choice < 0 || choice > 3) return null;
  const quiz = quizFor(me.id, dayNo(todayWib()));
  const item = quiz[index];
  if (!item) return null;
  let saved = false;
  const result = await playTurn(me.id, "kuis", (before) => {
    const given = before?.state ?? [];
    if (given.length !== index) return null;
    saved = true;
    const state = [...given, String(choice)];
    const right = state.filter((c, i) => Number(c) === quiz[i].answer).length;
    return { score: right, reward: state.length === QUIZ_SIZE ? quizPoints(right) : 0, state };
  });
  if (!saved) return null;
  const last = index === QUIZ_SIZE - 1;
  if (last) revalidatePath("/akun/main");
  return { right: choice === item.answer, answer: item.answer, fact: item.fact, result: last ? result : null };
}

export type GuessResult =
  | { ok: false; message: string }
  | { ok: true; marks: Mark[]; word: string | null; result: PlayResult };

export async function guessWord(raw: string): Promise<GuessResult> {
  const me = await player();
  const guess = String(raw).toUpperCase();
  if (!me) return { ok: false, message: "Permainan sedang ditutup." };
  if (!/^[A-Z]{5}$/.test(guess)) return { ok: false, message: "Isi lima huruf dulu." };
  const word = wordFor(dayNo(todayWib()));
  let message = "";
  let over = false;
  const result = await playTurn(me.id, "kata", (before) => {
    const given = before?.state ?? [];
    if (given.length >= WORD_TRIES || given.includes(word)) {
      message = "Kata hari ini sudah selesai. Besok ada kata baru.";
      return null;
    }
    if (given.includes(guess)) {
      message = "Kata itu sudah kamu coba.";
      return null;
    }
    const state = [...given, guess];
    const won = guess === word;
    over = won || state.length === WORD_TRIES;
    // Fewer tries is a better score.
    return { score: won ? WORD_TRIES + 1 - state.length : 0, reward: won ? 2 : 0, state };
  });
  if (message) return { ok: false, message };
  if (over) revalidatePath("/akun/main");
  return { ok: true, marks: markGuess(guess, word), word: over ? word : null, result };
}