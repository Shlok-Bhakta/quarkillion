import { animate } from "motion/react";
import { useEffect, useState } from "react";

export const DIVE_STEP_MS = 620;
export const prefersStill = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useTicked(target: number, seconds = 0.7, from = 0): number {
  const [shown, setShown] = useState(() => (prefersStill() ? target : from));
  useEffect(() => {
    if (prefersStill()) {
      setShown(target);
      return;
    }
    const ticking = animate(from, target, { duration: seconds, ease: [0.2, 0.7, 0.2, 1], onUpdate: setShown });
    return () => ticking.stop();
  }, [target, seconds, from]);
  return shown;
}
