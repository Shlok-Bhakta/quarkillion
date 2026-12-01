import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { findAnswer, suggest } from "../shared/match.ts";
import { MISS, percentText, pointsOf, PROMPTS_PER_DAY, rarityOf, TIERS } from "../shared/tiers.ts";
import type { Day, Prompt } from "../shared/types.ts";
import { msLeft, SECONDS, TRIES, triesLeft, type Game, type Outcome } from "./game.ts";
import { DIVE_STEP_MS, prefersStill, useTicked } from "./motion.ts";
import { Scope } from "./Scope.tsx";

const LOW_MS = 8000;
const tierVar = (tier: number | null) => ({ "--tier": tier === null ? "var(--lost)" : `var(--t${tier})` }) as CSSProperties;
const swap = {
  initial: { opacity: 0, y: 14, filter: "blur(8px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: { opacity: 0, y: -14, filter: "blur(8px)" },
  transition: { duration: 0.32 },
};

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

function useMsLeft(game: Game, running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [running, game.startedAt]);
  return msLeft(game, Math.max(now, game.startedAt ?? 0));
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
  const tier = outcome.tier;
  const points = useTicked(pointsOf(tier), 0.8);
  const rarity = useTicked(outcome.rank === null ? 100 : rarityOf(outcome.rank, prompt.answers), 0.9, 100);
  return (
    <motion.div className="readout" style={tierVar(tier)} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      <div className="readout-top">
        <motion.p className="verdict" initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 16 }}>
          {tier === null ? MISS.verdict : TIERS[tier].verdict}
        </motion.p>
        <output className="points">+{Math.round(points)}</output>
      </div>
      <strong className="answer">{outcome.label ?? "Nothing landed"}</strong>
      <p className="rarity">
        {outcome.rank === null ? (
          "No answer on the list in time."
        ) : (
          <>
            Top <b>{percentText(rarity)}</b> most obscure: only {percentText(rarity)} of guesses go this deep
          </>
        )}
      </p>
    </motion.div>
  );
}

export function Play(props: {
  day: Day;
  game: Game;
  revealing: boolean;
  onBegin: () => void;
  onGuess: (input: string, draft: string) => void;
  onSkip: (draft: string) => void;
  onTimeUp: (draft: string, index: number, startedAt: number) => void;
  onNext: () => void;
}) {
  const { day, game, revealing } = props;
  const index = revealing ? game.outcomes.length - 1 : game.outcomes.length;
  const prompt = day.prompts[index];
  const outcome = revealing ? game.outcomes[index] : null;
  const running = outcome === null;
  const [draft, setDraft] = useState("");
  const [armed, setArmed] = useState(false);
  const [nudged, setNudged] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const entry = useRef<HTMLFormElement>(null);
  const typed = useRef(draft);
  typed.current = draft;
  const level = useDive(outcome ? (outcome.tier ?? 0) : null);
  const landed = outcome !== null && (outcome.tier === null || level === outcome.tier);
  const last = index === PROMPTS_PER_DAY - 1;
  const left = useMsLeft(game, running);
  const offers = useMemo(() => (running ? suggest(draft, prompt) : []), [running, draft, prompt]);
  const { onBegin, onTimeUp } = props;

  useEffect(() => {
    if (running && game.startedAt === null) onBegin();
  }, [running, game.startedAt, onBegin]);

  useEffect(() => {
    if (running && game.startedAt !== null && left === 0) onTimeUp(typed.current, game.outcomes.length, game.startedAt);
  }, [running, game.startedAt, game.outcomes.length, left, onTimeUp]);

  useEffect(() => {
    if (game.misses === 0 || prefersStill()) return;
    entry.current?.animate([{ translate: "0" }, { translate: "-8px" }, { translate: "7px" }, { translate: "-4px" }, { translate: "0" }], { duration: 320 });
  }, [game.misses]);

  const clear = () => {
    setDraft("");
    setArmed(false);
    setNudged(false);
  };

  useEffect(clear, [game.outcomes.length]);

  const send = (text: string) => {
    props.onGuess(text, draft);
    clear();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (findAnswer(text, prompt) || offers.length === 0) send(text);
    else setNudged(true);
  };

  const next = () => {
    flushSync(props.onNext);
    input.current?.focus();
  };

  const skip = () => {
    if (!armed) return setArmed(true);
    clear();
    props.onSkip(draft);
  };

  return (
    <div className="play">
      <header className="masthead">
        <span className="wordmark small">Quarkillion</span>
        <ol className="pips" aria-label={`Prompt ${index + 1} of ${PROMPTS_PER_DAY}`}>
          {day.prompts.map((p, i) => {
            const done = game.outcomes[i];
            const shown = done && (i < index || landed);
            return <li key={p.key} data-state={shown ? (done.tier === null ? "lost" : "done") : i === index ? "now" : "ahead"} style={shown ? tierVar(done.tier) : undefined} />;
          })}
        </ol>
      </header>

      <div className="clock" role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`} data-low={(running && left <= LOW_MS) || undefined} data-off={!running || undefined}>
        <span className="clock-bar">
          <span style={{ scale: `${left / (SECONDS * 1000)} 1` }} />
        </span>
        <span className="clock-count">{Math.ceil(left / 1000)}</span>
        <span className="tries" aria-label={`${triesLeft(game)} of ${TRIES} tries left`}>
          {Array.from({ length: TRIES }, (_, i) => (
            <i key={i} data-spent={i >= triesLeft(game) || undefined} />
          ))}
        </span>
      </div>

      <AnimatePresence mode="popLayout" initial={false}>
        <motion.h1 key={prompt.key} className="prompt" {...swap}>
          <PromptText prompt={prompt} />
        </motion.h1>
      </AnimatePresence>

      <div className="action">
        {outcome ? (
          landed ? (
            <>
              <Readout outcome={outcome} prompt={prompt} />
              <motion.button className="primary" onClick={next} autoFocus whileTap={{ scale: 0.97 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
                {last ? "See your result" : "Next prompt"}
              </motion.button>
            </>
          ) : (
            <div className="descent" style={tierVar(level)} aria-live="polite">
              <span>Diving</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.strong key={level} {...swap} transition={{ duration: 0.2 }}>
                  {TIERS[level].name}
                </motion.strong>
              </AnimatePresence>
            </div>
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
                  setNudged(false);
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
              <motion.button className="primary" type="submit" whileTap={{ scale: 0.95 }}>
                Dive
              </motion.button>
            </form>
            <div className="under">
              {offers.length > 0 ? (
                <div className="offers" data-nudged={nudged || undefined} role="group" aria-label="Did you mean">
                  <span className="offers-ask">{nudged ? "Tap one:" : "Did you mean"}</span>
                  {offers.map((answer) => (
                    <motion.button key={answer.label} type="button" className="offer" onClick={() => send(answer.label)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.95 }}>
                      {answer.label}
                    </motion.button>
                  ))}
                </div>
              ) : (
                <p className="status" aria-live="polite">
                  {game.misses > 0 ? "Not on the list." : ""}
                </p>
              )}
              <button className="quiet" type="button" onClick={skip}>
                {armed ? "Skip for 0?" : "Skip"}
              </button>
            </div>
          </>
        )}
      </div>

      <Scope level={level} lost={landed && outcome?.tier === null} />
    </div>
  );
}
