import { useEffect, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { pointsOf, PROMPTS_PER_DAY } from "../shared/tiers.ts";
import type { Day, Prompt } from "../shared/types.ts";
import { triesLeft, type Game, type Outcome } from "./game.ts";
import { DIVE_STEP_MS, prefersStill } from "./motion.ts";
import { Scope } from "./Scope.tsx";

function ordinal(n: number): string {
  const tail = n % 100;
  const suffix = tail >= 11 && tail <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}

function useDive(target: number | null): number {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (target === null) {
      setLevel(0);
      return;
    }
    if (prefersStill()) {
      setLevel(target);
      return;
    }
    if (level >= target) return;
    const timer = setTimeout(() => setLevel(level + 1), DIVE_STEP_MS);
    return () => clearTimeout(timer);
  }, [target, level]);
  return target === null ? 0 : Math.min(level, target);
}

export function PromptText({ prompt }: { prompt: Prompt }) {
  return (
    <>
      {prompt.text}
      {prompt.twist && (
        <>
          {" "}
          that starts with <span className="letter">{prompt.twist}</span>
        </>
      )}
    </>
  );
}

function Readout({ outcome, prompt }: { outcome: Outcome; prompt: Prompt }) {
  const lost = outcome.tier === null;
  return (
    <div className="readout" data-lost={lost || undefined} style={{ "--tier": lost ? "var(--lost)" : `var(--t${outcome.tier})` } as React.CSSProperties}>
      <div className="readout-text">
        <strong>{outcome.label ?? "Out of focus"}</strong>
        <span>{lost ? "No answer on the list" : outcome.rank === 1 ? `The best known of ${prompt.answers.length}` : `${ordinal(outcome.rank!)} best known of ${prompt.answers.length}`}</span>
      </div>
      <output className="points">+{pointsOf(outcome.tier)}</output>
    </div>
  );
}

export function Play(props: { day: Day; game: Game; revealing: boolean; onGuess: (input: string) => void; onSkip: () => void; onNext: () => void }) {
  const { day, game, revealing } = props;
  const index = revealing ? game.outcomes.length - 1 : game.outcomes.length;
  const prompt = day.prompts[index];
  const outcome = revealing ? game.outcomes[index] : null;
  const [draft, setDraft] = useState("");
  const [armed, setArmed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const entry = useRef<HTMLFormElement>(null);
  const level = useDive(outcome ? (outcome.tier ?? 0) : null);
  const landed = outcome !== null && (outcome.tier === null || level === outcome.tier);
  const last = index === PROMPTS_PER_DAY - 1;

  useEffect(() => {
    if (game.misses === 0 || prefersStill()) return;
    entry.current?.animate([{ translate: "0" }, { translate: "-7px" }, { translate: "6px" }, { translate: "-3px" }, { translate: "0" }], { duration: 320 });
  }, [game.misses]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    props.onGuess(draft);
    setArmed(false);
    setDraft("");
  };

  const next = () => {
    flushSync(props.onNext);
    input.current?.focus();
  };

  const skip = () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    setDraft("");
    props.onSkip();
  };

  return (
    <div className="play">
      <header className="masthead">
        <span className="wordmark small">Quarkillion</span>
        <ol className="pips" aria-label={`Prompt ${index + 1} of ${PROMPTS_PER_DAY}`}>
          {day.prompts.map((p, i) => {
            const done = game.outcomes[i];
            const shown = done && (i < index || landed);
            return (
              <li
                key={p.key}
                data-state={shown ? (done.tier === null ? "lost" : "done") : i === index ? "now" : "ahead"}
                style={shown && done.tier !== null ? ({ "--tier": `var(--t${done.tier})` } as React.CSSProperties) : undefined}
              />
            );
          })}
        </ol>
      </header>

      <h1 className="prompt">
        <PromptText prompt={prompt} />
      </h1>

      <div className="action">
        {outcome ? (
          landed ? (
            <>
              <Readout outcome={outcome} prompt={prompt} />
              <button className="primary" onClick={next} autoFocus>
                {last ? "See your result" : "Next prompt"}
              </button>
            </>
          ) : (
            <p className="status" aria-live="polite">
              Diving
            </p>
          )
        ) : (
          <>
            <form className="entry" onSubmit={submit} ref={entry}>
              <input
                ref={input}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setArmed(false);
                }}
                aria-label="Your answer"
                placeholder="Your answer"
                enterKeyHint="go"
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                maxLength={80}
              />
              <button className="primary" type="submit">
                Dive
              </button>
            </form>
            <div className="under">
              <p className="status" aria-live="polite">
                {game.misses > 0 ? `Not on the list. ${triesLeft(game)} ${triesLeft(game) === 1 ? "try" : "tries"} left.` : ""}
              </p>
              <button className="quiet" type="button" onClick={skip}>
                {armed ? "Tap again to skip for 0" : "Skip"}
              </button>
            </div>
          </>
        )}
      </div>

      <Scope level={level} lost={landed && outcome?.tier === null} />
    </div>
  );
}
