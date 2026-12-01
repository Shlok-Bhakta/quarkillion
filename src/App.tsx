import { useEffect, useMemo, useState } from "react";
import { unpack } from "../shared/build.ts";
import { localDay } from "../shared/days.ts";
import type { Day, PackedDay } from "../shared/types.ts";
import { guess, isDone, loadGame, saveGame, skip, type Game } from "./game.ts";
import { Intro } from "./Intro.tsx";
import { Play } from "./Play.tsx";
import { Result } from "./Result.tsx";

type Loaded = { state: "loading" } | { state: "failed" } | { state: "ready"; day: Day };

const dayUrl = (name: string) => `${import.meta.env.BASE_URL}days/${name}.json`;

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

async function fetchDay(today: string): Promise<Day> {
  try {
    return unpack(await fetchJson<PackedDay>(dayUrl(today)));
  } catch {
    const index = await fetchJson<{ first: string; last: string }>(dayUrl("index"));
    return unpack(await fetchJson<PackedDay>(dayUrl(today < index.first ? index.first : index.last)));
  }
}

function useDay(today: string): Loaded {
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });
  useEffect(() => {
    let current = true;
    fetchDay(today).then(
      (day) => current && setLoaded({ state: "ready", day }),
      () => current && setLoaded({ state: "failed" }),
    );
    return () => {
      current = false;
    };
  }, [today]);
  return loaded;
}

function Session({ day, today }: { day: Day; today: string }) {
  const [game, setGame] = useState<Game>(() => loadGame(day.day));
  const [started, setStarted] = useState(() => game.outcomes.length > 0 || game.misses > 0);
  const [revealing, setRevealing] = useState(false);

  const play = (next: Game) => {
    if (next.outcomes.length > game.outcomes.length) setRevealing(true);
    setGame(next);
    saveGame(day.day, next);
  };

  if (!started) return <Intro day={day} onStart={() => setStarted(true)} />;
  if (isDone(game) && !revealing) return <Result day={day} game={game} today={today} />;
  return (
    <Play
      day={day}
      game={game}
      revealing={revealing}
      onGuess={(input) => play(guess(game, day, input))}
      onSkip={() => play(skip(game))}
      onNext={() => setRevealing(false)}
    />
  );
}

export function App() {
  const today = useMemo(() => localDay(new Date()), []);
  const loaded = useDay(today);
  return (
    <main className="page">
      {loaded.state === "ready" && <Session key={loaded.day.day} day={loaded.day} today={today} />}
      {loaded.state === "failed" && (
        <div className="notice" role="alert">
          <h1 className="wordmark">Quarkillion</h1>
          <p>Today's puzzle didn't load. Check your connection, then reload.</p>
          <button className="primary" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      )}
    </main>
  );
}
