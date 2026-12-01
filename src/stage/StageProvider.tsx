import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { prefersStill } from "../motion.ts";
import type { Stage, View } from "./stage.ts";

type Screen = { flat: boolean; show: (view: View) => void };

const StageContext = createContext<Screen>({ flat: true, show: () => undefined });

export const useStage = () => useContext(StageContext);

export function StageProvider({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const view = useRef<View>({ level: 0, lost: false });
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    let current = true;
    import("./stage.ts").then(
      ({ Stage }) => {
        if (!current || !canvas.current) return;
        try {
          stage.current = new Stage(canvas.current, prefersStill());
          stage.current.show(view.current);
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
  }, []);

  const screen = useMemo<Screen>(
    () => ({
      flat,
      show: (next) => {
        view.current = next;
        stage.current?.show(next);
      },
    }),
    [flat],
  );

  return (
    <StageContext.Provider value={screen}>
      {!flat && <canvas ref={canvas} className="stage" aria-hidden="true" />}
      {children}
    </StageContext.Provider>
  );
}
