import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { findAnswer, suggest } from "../shared/match.ts";
import { MISS, PLANCK, percentText, pointsOf, PROMPTS_PER_DAY, rarityOf, TIERS } from "../shared/tiers.ts";
import type { Day, Prompt } from "../shared/types.ts";
import { DepthHud, Focus } from "./Focus.tsx";
import { msLeft, SECONDS, tiersOf, type Game, type Outcome } from "./game.ts";
import { depthOf } from "./journey.ts";
import { prefersStill, useTicked } from "./motion.ts";
import { useJourney } from "./stage/StageProvider.tsx";
import { buzz, useVisibleViewport } from "./viewport.ts";

const LOW_MS = 8000;
const NEXT_AFTER_MS = 700;
export const tierVar = (tier: number | null) => ({ "--tier": tier === null ? "var(--lost)" : `var(--t${tier})` }) as CSSProperties;
const swap = {
  initial: { opacity: 0, y: 14, filter: "blur(8px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: { opacity: 0, y: -14, filter: "blur(8px)" },
  transition: { duration: 0.32 },
};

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

function useAfter(ms: number, key: unknown): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    setDone(false);
    const timer = setTimeout(() => setDone(true), prefersStill() ? 0 : ms);
    return () => clearTimeout(timer);
  }, [ms, key]);
  return done;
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

export const rarityOfOutcome = (outcome: Outcome, prompt: Prompt) => (outcome.rank === null ? 100 : rarityOf(outcome.rank, prompt.answers));

export function Rarity({ outcome, rarity }: { outcome: Outcome; rarity: number }) {
  if (outcome.rank === null || outcome.tier === PLANCK) return null;
  return (
    <span className="pill" aria-label={`Top ${percentText(rarity)} most obscure`}>
      top {percentText(rarity)}
    </span>
  );
}

function Readout({ outcome, prompt }: { outcome: Outcome; prompt: Prompt }) {
  const tier = outcome.tier;
  const points = useTicked(pointsOf(tier), 0.8);
  const rarity = useTicked(rarityOfOutcome(outcome, prompt), 0.9, 100);
  return (
    <motion.div className="readout" style={tierVar(tier)} data-planck={tier === PLANCK || undefined} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      <div className="readout-top">
        <motion.p className="verdict" initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 16 }}>
          {tier === null ? MISS.verdict : TIERS[tier].verdict}
        </motion.p>
        <output className="points">+{Math.round(points)}</output>
      </div>
      <p className="answer">
        <strong>{outcome.label ?? "—"}</strong>
        <Rarity outcome={outcome} rarity={rarity} />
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
  useVisibleViewport();
  const index = revealing ? game.outcomes.length - 1 : game.outcomes.length;
  const prompt = day.prompts[index];
  const outcome = revealing ? game.outcomes[index] : null;
  const running = outcome === null;
  const [draft, setDraft] = useState("");
  const [armed, setArmed] = useState(false);
  const [nudged, setNudged] = useState(false);
  const [missed, setMissed] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const entry = useRef<HTMLFormElement>(null);
  const typed = useRef(draft);
  typed.current = draft;
  const tiers = tiersOf(game);
  const lost = outcome !== null && outcome.tier === null;
  useJourney(depthOf(tiers), lost);
  const settled = useAfter(NEXT_AFTER_MS, game.outcomes.length);
  const last = index === PROMPTS_PER_DAY - 1;
  const left = useMsLeft(game, running);
  const offer = useMemo(() => (running ? suggest(draft, prompt) : null), [running, draft, prompt]);
  const { onBegin, onTimeUp } = props;

  useEffect(() => {
    if (running && game.startedAt === null) onBegin();
  }, [running, game.startedAt, onBegin]);

  useEffect(() => {
    if (running && game.startedAt !== null && left === 0) onTimeUp(typed.current, game.outcomes.length, game.startedAt);
  }, [running, game.startedAt, game.outcomes.length, left, onTimeUp]);

  useEffect(() => {
    if (game.misses === 0) return;
    buzz([18, 40, 18]);
    if (prefersStill()) return;
    entry.current?.animate([{ translate: "0" }, { translate: "-8px" }, { translate: "7px" }, { translate: "-4px" }, { translate: "0" }], { duration: 320 });
  }, [game.misses]);

  useEffect(() => {
    if (!outcome) return;
    buzz(outcome.tier === null ? 60 : outcome.tier >= PLANCK ? [30, 50, 30, 50, 80] : 25);
  }, [outcome]);

  const clear = () => {
    setDraft("");
    setArmed(false);
    setNudged(false);
    setMissed(null);
  };

  useEffect(clear, [game.outcomes.length]);

  const send = (text: string) => {
    const hit = findAnswer(text, prompt);
    props.onGuess(text, draft);
    clear();
    if (!hit) setMissed(text);
    input.current?.focus();
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (findAnswer(text, prompt) || !offer) send(text);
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
            return <li key={p.key} data-state={done ? (done.tier === null ? "lost" : "done") : i === index ? "now" : "ahead"} style={done ? tierVar(done.tier) : undefined} />;
          })}
        </ol>
      </header>

      <div className="clock" role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`} data-low={(running && left <= LOW_MS) || undefined} data-off={!running || undefined}>
        <span className="clock-bar">
          <span style={{ scale: `${left / (SECONDS * 1000)} 1` }} />
        </span>
        <span className="clock-count">{Math.ceil(left / 1000)}</span>
      </div>

      <AnimatePresence mode="popLayout" initial={false}>
        <motion.h1 key={prompt.key} className="prompt" {...swap}>
          <PromptText prompt={prompt} />
        </motion.h1>
      </AnimatePresence>

      <Focus className="play-focus">
        <DepthHud lost={lost} />
      </Focus>

      <div className="dock">
        {outcome ? (
          <>
            <Readout outcome={outcome} prompt={prompt} />
            <motion.button className="primary" onClick={next} disabled={!settled} whileTap={{ scale: 0.97 }} initial={{ opacity: 0 }} animate={{ opacity: settled ? 1 : 0.35 }}>
              {last ? "See your result" : "Next prompt"}
            </motion.button>
          </>
        ) : (
          <>
            <div className="under">
              {offer ? (
                <motion.button
                  key={offer.label}
                  type="button"
                  className="offer"
                  aria-label={`Did you mean ${offer.label}`}
                  data-nudged={nudged || undefined}
                  onClick={() => send(offer.label)}
                  onPointerDown={(e) => e.preventDefault()}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <span className="offer-icon" aria-hidden="true">
                    ↵
                  </span>
                  {offer.label}
                </motion.button>
              ) : (
                <p className="status" aria-live="polite" aria-label={missed ? `${missed} isn't on the list` : undefined}>
                  {missed && (
                    <>
                      <span aria-hidden="true">✕</span> <s>{missed}</s>
                    </>
                  )}
                </p>
              )}
              <button className="quiet" type="button" onClick={skip}>
                {armed ? "Skip?" : "Skip"}
              </button>
            </div>
            <form className="entry" onSubmit={submit} ref={entry}>
              <input
                ref={input}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setArmed(false);
                  setNudged(false);
                  setMissed(null);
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
              <motion.button className="primary" type="submit" whileTap={{ scale: 0.95 }} onPointerDown={(e) => e.preventDefault()}>
                Dive
              </motion.button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
