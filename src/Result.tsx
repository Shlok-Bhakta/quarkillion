import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { shareText } from "../shared/share.ts";
import { emojiOf, MAX_SCORE, MISS, pointsOf, scoreOf, TIERS } from "../shared/tiers.ts";
import type { Day } from "../shared/types.ts";
import { DepthHud, Focus } from "./Focus.tsx";
import { statsOn, tiersOf, wikiUrl, type Game } from "./game.ts";
import { depthOf } from "./journey.ts";
import { useTicked } from "./motion.ts";
import { PromptText, rarityLine, rarityOfOutcome, tierVar } from "./Play.tsx";
import { useJourney } from "./stage/StageProvider.tsx";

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

const Ticked = ({ value }: { value: number }) => <>{Math.round(useTicked(value, 1.1))}</>;

export function Result({ day, game, today }: { day: Day; game: Game; today: string }) {
  const tiers = tiersOf(game);
  const text = shareText(day.number, tiers);
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const countdown = useCountdown();
  const stats = statsOn(today);
  const score = useTicked(scoreOf(tiers), 1.4);
  useJourney(depthOf(tiers));

  return (
    <div className="result">
      <header className="masthead">
        <h1 className="wordmark small">Quarkillion</h1>
        <span className="number">#{day.number}</span>
      </header>

      <div className="hero">
        <div className="score" aria-label={`${scoreOf(tiers)} of ${MAX_SCORE}`}>
          <output>{Math.round(score)}</output>
          <span>of {MAX_SCORE}</span>
        </div>
        <Focus className="result-focus">
          <DepthHud score={null} />
        </Focus>
      </div>

      <ol className="depths" aria-label="Your seven depths">
        {tiers.map((tier, i) => (
          <motion.li key={i} style={tierVar(tier)} initial={{ opacity: 0, y: 18, rotateX: -80 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ delay: 0.25 + i * 0.09, type: "spring", stiffness: 300, damping: 18 }}>
            {emojiOf(tier)}
          </motion.li>
        ))}
      </ol>

      <motion.button className="primary" onClick={async () => setCopied((await copy(text)) ? "yes" : "failed")} data-copied={copied === "yes" || undefined} whileTap={{ scale: 0.97 }}>
        {copied === "yes" ? "Copied" : "Copy result"}
      </motion.button>
      {copied === "failed" && <textarea className="manual" readOnly value={text} rows={6} onFocus={(e) => e.target.select()} aria-label="Your result, to copy by hand" />}

      <ol className="recap">
        {day.prompts.map((prompt, i) => {
          const outcome = game.outcomes[i];
          const obvious = prompt.answers[0];
          const deepestAnswer = prompt.answers[prompt.answers.length - 1];
          return (
            <motion.li key={prompt.key} style={tierVar(outcome.tier)} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + i * 0.07, duration: 0.3 }}>
              <p className="recap-prompt">
                <PromptText prompt={prompt} />
              </p>
              <p className="recap-answer">
                <span>{outcome.label ? <Wiki label={outcome.label} title={outcome.wiki} /> : "No answer"}</span>
                <output>+{pointsOf(outcome.tier)}</output>
              </p>
              <p className="recap-verdict">
                <b>{outcome.tier === null ? MISS.verdict : TIERS[outcome.tier].verdict}</b> · {rarityLine(outcome, rarityOfOutcome(outcome, prompt))}
              </p>
              <p className="recap-range">
                Most obvious: <Wiki label={obvious.label} title={obvious.wiki} />. Deepest: <Wiki label={deepestAnswer.label} title={deepestAnswer.wiki} />.
              </p>
            </motion.li>
          );
        })}
      </ol>

      <p className="method">
        Fame is how many pages an answer has across Wikipedia's languages and sister sites. From it we guess how often people would think of each answer. "Top 5% obscure" means only 5 in 100 guesses would go as deep as yours. Every 100 points zooms one stop deeper, from the tree down to the quark, and 🌌 answers can take you past it.
      </p>

      <dl className="stats">
        <div>
          <dt>Next puzzle</dt>
          <dd>{countdown}</dd>
        </div>
        <div>
          <dt>Streak</dt>
          <dd>
            <Ticked value={stats.streak} />
          </dd>
        </div>
        <div>
          <dt>Best</dt>
          <dd>
            <Ticked value={stats.best} />
          </dd>
        </div>
      </dl>
    </div>
  );
}
