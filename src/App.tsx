import { MotionConfig } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { unpack } from "../shared/build.ts";
import { localDay } from "../shared/days.ts";
import type { Day, PackedDay } from "../shared/types.ts";
import { begin, guess, isDone, loadGame, msLeft, saveGame, skip, timeUp, type Game } from "./game.ts";
import { Intro } from "./Intro.tsx";
import { Play } from "./Play.tsx";
import { Result } from "./Result.tsx";
import { StageProvider } from "./stage/StageProvider.tsx";
import { useLockedView, useVisibleViewport } from "./viewport.ts";

type Loaded = { state: "loading" } | { state: "failed" } | { state: "ready"; day: Day };

const dayUrl = (name: string) => `${import.meta.env.BASE_URL}days/${name}.json`;

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

const RETRY_AFTER_MS = 1500;

async function fetchDay(today: string): Promise<Day> {
  try {
    return unpack(await fetchJson<PackedDay>(dayUrl(today)));
  } catch {
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    return unpack(await fetchJson<PackedDay>(dayUrl(today)));
  }
}

function useToday(): string {
  const [today, setToday] = useState(() => localDay(new Date()));
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") setToday(localDay(new Date()));
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, []);
  return today;
}

function useDay(today: string): Loaded {
  const [answer, setAnswer] = useState<{ today: string; loaded: Loaded } | null>(null);
  useEffect(() => {
    let current = true;
    fetchDay(today).then(
      (day) => current && setAnswer({ today, loaded: { state: "ready", day } }),
      () => current && setAnswer({ today, loaded: { state: "failed" } }),
    );
    return () => {
      current = false;
    };
  }, [today]);
  return answer?.today === today ? answer.loaded : { state: "loading" };
}

function Session({ day, today }: { day: Day; today: string }) {
  const [game, setGame] = useState<Game>(() => loadGame(day.day));
  const [started, setStarted] = useState(() => game.outcomes.length > 0 || game.misses > 0 || game.startedAt !== null);
  const [revealing, setRevealing] = useState(false);
  const latest = useRef(game);
  latest.current = game;

  const play = useCallback(
    (move: (game: Game) => Game) => {
      const before = latest.current;
      const next = move(before);
      if (next === before) return;
      latest.current = next;
      if (next.outcomes.length > before.outcomes.length) setRevealing(true);
      setGame(next);
      saveGame(day.day, next);
    },
    [day.day],
  );
  const onBegin = useCallback(() => play((g) => begin(g, Date.now())), [play]);
  const onTimeUp = useCallback(
    (draft: string, index: number, startedAt: number) =>
      play((g) => (g.outcomes.length === index && g.startedAt === startedAt ? timeUp(g, day, draft) : g)),
    [play, day],
  );
  const late = (g: Game) => g.startedAt !== null && msLeft(g, Date.now()) === 0;

  const start = () => {
    flushSync(() => setStarted(true));
    document.querySelector<HTMLInputElement>(".entry input")?.focus();
  };

  if (!started) return <Intro day={day} onStart={start} />;
  if (isDone(game) && !revealing) return <Result day={day} game={game} today={today} />;
  return (
    <Play
      day={day}
      game={game}
      revealing={revealing}
      onBegin={onBegin}
      onGuess={(input, draft) => play((g) => (late(g) ? timeUp(g, day, draft) : guess(g, day, input)))}
      onSkip={(draft) => play((g) => (late(g) ? timeUp(g, day, draft) : skip(g)))}
      onTimeUp={onTimeUp}
      onNext={() => setRevealing(false)}
    />
  );
}

export function App() {
  const today = useToday();
  const loaded = useDay(today);
  useVisibleViewport();
  useLockedView();
  return (
    <MotionConfig reducedMotion="user">
      <StageProvider>
        <main className="page">
          {loaded.state === "ready" && <Session key={loaded.day.day} day={loaded.day} today={today} />}
          {loaded.state === "failed" && (
            <div className="notice" role="alert">
              <h1 className="wordmark">Quarkillion</h1>
              <p aria-hidden="true">✕</p>
              <button className="primary" onClick={() => location.reload()}>
                Reload
              </button>
            </div>
          )}
        </main>
      </StageProvider>
    </MotionConfig>
  );
}
