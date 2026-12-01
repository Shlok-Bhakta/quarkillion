import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { PROMPTS_PER_DAY, TIERS } from "../shared/tiers.ts";
import type { Day } from "../shared/types.ts";
import { SECONDS, TRIES } from "./game.ts";
import { DIVE_STEP_MS, prefersStill } from "./motion.ts";
import { Scope } from "./Scope.tsx";

const DEEPEST = TIERS.length - 1;

export function Intro({ day, onStart }: { day: Day; onStart: () => void }) {
  const [level, setLevel] = useState(() => (prefersStill() ? DEEPEST : 0));
  useEffect(() => {
    if (level >= DEEPEST) return;
    const timer = setTimeout(() => setLevel(level + 1), level === 0 ? DIVE_STEP_MS * 2.5 : DIVE_STEP_MS * 1.4);
    return () => clearTimeout(timer);
  }, [level]);

  return (
    <div className="intro">
      <header className="masthead">
        <h1 className="wordmark">Quarkillion</h1>
        <span className="number">#{day.number}</span>
      </header>
      <p className="pitch">Every prompt has hundreds of right answers. Skip the one everybody would say: the more obscure yours is, the deeper you dive and the more it scores.</p>
      <Scope level={level} legend />
      <p className="rules">
        {PROMPTS_PER_DAY} prompts. {SECONDS} seconds and {TRIES} tries each.
      </p>
      <motion.button className="primary" onClick={onStart} whileTap={{ scale: 0.97 }}>
        Start the clock
      </motion.button>
    </div>
  );
}
