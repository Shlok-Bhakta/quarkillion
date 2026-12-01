import { addDays } from "../shared/days.ts";
import { findAnswer } from "../shared/match.ts";
import { PROMPTS_PER_DAY, scoreOf } from "../shared/tiers.ts";
import type { Day } from "../shared/types.ts";

export const TRIES = 3;
export const SECONDS = 30;

export type Outcome = {
  label: string | null;
  tier: number | null;
  rank: number | null;
  wiki: string | null;
};

export type Game = {
  outcomes: Outcome[];
  misses: number;
  startedAt: number | null;
};

export type Stats = { played: number; streak: number; best: number };

const MISSED: Outcome = { label: null, tier: null, rank: null, wiki: null };
const HISTORY_KEY = "quarkillion:history";
const KEPT_DAYS = 400;
const gameKey = (day: string) => `quarkillion:day:${day}`;

export const newGame = (): Game => ({ outcomes: [], misses: 0, startedAt: null });
export const isDone = (game: Game) => game.outcomes.length >= PROMPTS_PER_DAY;
export const tiersOf = (game: Game) => game.outcomes.map((outcome) => outcome.tier);
export const triesLeft = (game: Game) => TRIES - game.misses;
export const begin = (game: Game, now: number): Game => (game.startedAt === null && !isDone(game) ? { ...game, startedAt: now } : game);
export const msLeft = (game: Game, now: number) => (game.startedAt === null ? SECONDS * 1000 : Math.max(0, SECONDS * 1000 - (now - game.startedAt)));

export function guess(game: Game, day: Day, input: string): Game {
  if (isDone(game)) return game;
  const answer = findAnswer(input, day.prompts[game.outcomes.length]);
  if (answer) {
    const outcome = { label: answer.label, tier: answer.tier, rank: answer.rank, wiki: answer.wiki };
    return { outcomes: [...game.outcomes, outcome], misses: 0, startedAt: null };
  }
  if (game.misses + 1 >= TRIES) return skip(game);
  return { ...game, misses: game.misses + 1 };
}

export function skip(game: Game): Game {
  if (isDone(game)) return game;
  return { outcomes: [...game.outcomes, MISSED], misses: 0, startedAt: null };
}

export function timeUp(game: Game, day: Day, draft: string): Game {
  const answered = guess({ ...game, misses: 0 }, day, draft);
  return answered.outcomes.length > game.outcomes.length ? answered : skip(game);
}

function read<T>(key: string): T | null {
  try {
    const saved = localStorage.getItem(key);
    return saved ? (JSON.parse(saved) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return;
  }
}

export function loadGame(day: string): Game {
  const saved = read<Game>(gameKey(day));
  if (!saved || !Array.isArray(saved.outcomes)) return newGame();
  return { outcomes: saved.outcomes, misses: saved.misses ?? 0, startedAt: saved.startedAt ?? null };
}

export function saveGame(day: string, game: Game) {
  write(gameKey(day), game);
  if (!isDone(game)) return;
  const history = { ...read<Record<string, number>>(HISTORY_KEY), [day]: scoreOf(tiersOf(game)) };
  const kept = Object.keys(history).sort().slice(-KEPT_DAYS);
  write(HISTORY_KEY, Object.fromEntries(kept.map((d) => [d, history[d]])));
}

export function statsOn(today: string, history: Record<string, number> | null = read(HISTORY_KEY)): Stats {
  const scores = history ?? {};
  let streak = 0;
  let day = today in scores ? today : addDays(today, -1);
  while (day in scores) {
    streak++;
    day = addDays(day, -1);
  }
  const all = Object.values(scores);
  return { played: all.length, streak, best: all.length ? Math.max(...all) : 0 };
}

export const wikiUrl = (title: string) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
