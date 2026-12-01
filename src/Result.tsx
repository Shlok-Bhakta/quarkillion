import { useEffect, useState } from "react";
import { shareText } from "../shared/share.ts";
import { emojiOf, MAX_SCORE, pointsOf, scoreOf } from "../shared/tiers.ts";
import type { Day } from "../shared/types.ts";
import { statsOn, tiersOf, wikiUrl, type Game } from "./game.ts";
import { PromptText } from "./Play.tsx";

const pad = (n: number) => String(n).padStart(2, "0");

function untilTomorrow(): string {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const seconds = Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

function useCountdown(): string {
  const [left, setLeft] = useState(untilTomorrow);
  useEffect(() => {
    const timer = setInterval(() => setLeft(untilTomorrow()), 1000);
    return () => clearInterval(timer);
  }, []);
  return left;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    return copied;
  }
}

function Wiki({ label, title }: { label: string; title: string | null }) {
  if (!title) return <>{label}</>;
  return (
    <a href={wikiUrl(title)} target="_blank" rel="noreferrer">
      {label}
    </a>
  );
}

export function Result({ day, game, today }: { day: Day; game: Game; today: string }) {
  const tiers = tiersOf(game);
  const text = shareText(day.number, tiers);
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const countdown = useCountdown();
  const stats = statsOn(today);

  return (
    <div className="result">
      <header className="masthead">
        <h1 className="wordmark small">Quarkillion</h1>
        <span className="number">#{day.number}</span>
      </header>

      <div className="score" aria-label={`${scoreOf(tiers)} of ${MAX_SCORE}`}>
        <output>{scoreOf(tiers)}</output>
        <span>of {MAX_SCORE}</span>
      </div>
      <p className="depths" aria-hidden="true">
        {tiers.map(emojiOf).join("")}
      </p>

      <button
        className="primary"
        onClick={async () => setCopied((await copy(text)) ? "yes" : "failed")}
        data-copied={copied === "yes" || undefined}
      >
        {copied === "yes" ? "Copied" : "Copy result"}
      </button>
      {copied === "failed" && <textarea className="manual" readOnly value={text} rows={6} onFocus={(e) => e.target.select()} aria-label="Your result, to copy by hand" />}

      <ol className="recap">
        {day.prompts.map((prompt, i) => {
          const outcome = game.outcomes[i];
          const common = prompt.answers[0];
          const deepest = prompt.answers[prompt.answers.length - 1];
          return (
            <li key={prompt.key} style={{ "--tier": outcome.tier === null ? "var(--lost)" : `var(--t${outcome.tier})` } as React.CSSProperties}>
              <p className="recap-prompt">
                <PromptText prompt={prompt} />
              </p>
              <p className="recap-answer">
                <span>
                  {emojiOf(outcome.tier)} {outcome.label ? <Wiki label={outcome.label} title={outcome.wiki} /> : "No answer"}
                </span>
                <output>+{pointsOf(outcome.tier)}</output>
              </p>
              <p className="recap-range">
                Best known: <Wiki label={common.label} title={common.wiki} />. Deepest: <Wiki label={deepest.label} title={deepest.wiki} />.
              </p>
            </li>
          );
        })}
      </ol>

      <p className="method">Fame is how many pages the answer has across Wikipedia's languages and its sister sites.</p>

      <dl className="stats">
        <div>
          <dt>Next puzzle</dt>
          <dd>{countdown}</dd>
        </div>
        <div>
          <dt>Streak</dt>
          <dd>{stats.streak}</dd>
        </div>
        <div>
          <dt>Best</dt>
          <dd>{stats.best}</dd>
        </div>
      </dl>
    </div>
  );
}
