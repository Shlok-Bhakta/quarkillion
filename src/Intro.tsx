import { motion } from "motion/react";
import { PROMPTS_PER_DAY, TIERS } from "../shared/tiers.ts";
import type { Day } from "../shared/types.ts";
import { Focus, JourneyStrip } from "./Focus.tsx";
import { SECONDS } from "./game.ts";
import { tierVar } from "./Play.tsx";
import { useJourney } from "./stage/StageProvider.tsx";

export function Intro({ day, onStart }: { day: Day; onStart: () => void }) {
  useJourney(0);
  return (
    <div className="intro">
      <header className="masthead">
        <h1 className="wordmark">Quarkillion</h1>
        <span className="number">#{day.number}</span>
      </header>
      <p className="pitch">
        You start at the tree of knowledge. Every right answer zooms you in, and the more obscure it is, the further you go. Seven galaxy-brain answers reach a quark.
      </p>
      <Focus className="intro-focus" />
      <JourneyStrip />
      <ol className="legend" aria-label="What an answer scores">
        {TIERS.map((tier, i) => (
          <li key={tier.name} style={tierVar(i)}>
            <span className="legend-emoji">{tier.emoji}</span>
            <span className="legend-verdict">{tier.verdict}</span>
            <b>+{tier.points}</b>
          </li>
        ))}
      </ol>
      <p className="rules">
        {PROMPTS_PER_DAY} prompts, {SECONDS} seconds each. Guess as often as you like. 🌌 is the rarest answer on the list.
      </p>
      <motion.button className="primary" onClick={onStart} whileTap={{ scale: 0.97 }}>
        Start the clock
      </motion.button>
    </div>
  );
}
