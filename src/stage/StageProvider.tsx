import { animate, useMotionValue, useMotionValueEvent, type MotionValue } from "motion/react";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { prefersStill } from "../motion.ts";
import type { Stage } from "./stage.ts";

type Screen = { flat: boolean; depth: MotionValue<number>; setLost: (lost: boolean) => void };

const StageContext = createContext<Screen | null>(null);

export function useStage(): Screen {
  const screen = useContext(StageContext);
  if (!screen) throw new Error("useStage needs a StageProvider");
  return screen;
}

const flightSeconds = (distance: number) => Math.min(2.8, 0.8 + distance * 1.1);

export function useJourney(target: number, lost = false): boolean {
  const { depth, setLost } = useStage();
  const [arrived, setArrived] = useState(() => Math.abs(depth.get() - target) < 0.001);
  useEffect(() => setLost(lost), [lost, setLost]);
  useEffect(() => {
    const distance = Math.abs(target - depth.get());
    if (prefersStill() || distance < 0.001) {
      depth.set(target);
      setArrived(true);
      return;
    }
    setArrived(false);
    const flight = animate(depth, target, { duration: flightSeconds(distance), ease: [0.45, 0, 0.15, 1], onComplete: () => setArrived(true) });
    return () => flight.stop();
  }, [target, depth]);
  return arrived;
}

export function StageProvider({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const lost = useRef(false);
  const depth = useMotionValue(0);
  const [flat, setFlat] = useState(false);
  if (import.meta.env.DEV) Object.assign(window, { quarkDepth: depth });

  useEffect(() => {
    let current = true;
    import("./stage.ts").then(
      ({ Stage }) => {
        if (!current || !canvas.current) return;
        try {
          stage.current = new Stage(canvas.current, prefersStill());
          stage.current.show({ level: depth.get(), lost: lost.current });
        } catch {
          setFlat(true);
        }
      },
      () => current && setFlat(true),
    );
    return () => {
      current = false;
      stage.current?.dispose();
      stage.current = null;
    };
  }, [depth]);

  useMotionValueEvent(depth, "change", (level) => stage.current?.show({ level, lost: lost.current }));

  const screen = useMemo<Screen>(
    () => ({
      flat,
      depth,
      setLost: (next) => {
        lost.current = next;
        stage.current?.show({ level: depth.get(), lost: next });
      },
    }),
    [flat, depth],
  );

  return (
    <StageContext.Provider value={screen}>
      {!flat && <canvas ref={canvas} className="stage" aria-hidden="true" />}
      <div className="scrim" aria-hidden="true" />
      {children}
      <div className="bezel" aria-hidden="true" />
    </StageContext.Provider>
  );
}
