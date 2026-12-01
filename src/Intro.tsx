import { motion } from "motion/react";
import { PROMPTS_PER_DAY } from "../shared/tiers.ts";
import type { Day } from "../shared/types.ts";
import { Focus } from "./Focus.tsx";
import { useJourney } from "./stage/StageProvider.tsx";

export function Intro({ day, onStart }: { day: Day; onStart: () => void }) {
  useJourney(0);
  return (
    <div className="intro">
      <header className="masthead">
        <h1 className="wordmark">Quarkillion</h1>
        <span className="number">#{day.number}</span>
      </header>
      <Focus className="intro-focus" />
      <p className="rules">{PROMPTS_PER_DAY} prompts</p>
      <motion.button className="primary" onClick={onStart} whileTap={{ scale: 0.97 }}>
        Start the clock
      </motion.button>
    </div>
  );
}
