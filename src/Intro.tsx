import { useEffect, useState } from "react";
import { TIERS } from "../shared/tiers.ts";
import type { Day } from "../shared/types.ts";
import { Scope } from "./Scope.tsx";
import { DIVE_STEP_MS, prefersStill } from "./motion.ts";

const DEEPEST = TIERS.length - 1;

export function Intro({ day, onStart }: { day: Day; onStart: () => void }) {
  const [level, setLevel] = useState(() => (prefersStill() ? DEEPEST : 0));
  useEffect(() => {
    if (level >= DEEPEST) return;
    const timer = setTimeout(() => setLevel(level + 1), level === 0 ? DIVE_STEP_MS * 2 : DIVE_STEP_MS);
    return () => clearTimeout(timer);
  }, [level]);

  return (
    <div className="intro">
      <header className="masthead">
        <h1 className="wordmark">Quarkillion</h1>
        <span className="number">#{day.number}</span>
      </header>
      <p className="pitch">Seven science prompts. Any right answer scores, and the less famous it is, the deeper it takes you.</p>
      <Scope level={level} />
      <button className="primary" onClick={onStart}>
        Start today's dive
      </button>
    </div>
  );
}
