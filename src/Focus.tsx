import { motion, useMotionValueEvent, useTransform } from "motion/react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { fieldAt, lengthText, nextStop, stopAt, STOPS } from "./journey.ts";
import { useStage } from "./stage/StageProvider.tsx";

const HELIX = Array.from({ length: 41 }, (_, i) => {
  const x = -90 + i * 4.5;
  return { x, y: 24 * Math.sin((x / 90) * Math.PI * 2) };
});
const strand = (flip: 1 | -1) => HELIX.map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(1)},${(flip * y).toFixed(1)}`).join(" ");
const RUNGS = HELIX.filter((_, i) => i % 2 === 1 && Math.abs(HELIX[i].y) > 5);
const ring = (count: number, radius: number, turn = 0) =>
  Array.from({ length: count }, (_, i) => ({ x: radius * Math.cos((i * Math.PI * 2) / count + turn), y: radius * Math.sin((i * Math.PI * 2) / count + turn) }));
const NUCLEONS = [{ x: 0, y: 0 }, ...ring(6, 27), ...ring(6, 48, Math.PI / 6)];
const hexPath = (cx: number, cy: number, r: number) =>
  `M${ring(6, r, Math.PI / 6)
    .map((p) => `${(cx + p.x).toFixed(1)},${(cy + p.y).toFixed(1)}`)
    .join(" L")} Z`;
const TISSUE = Array.from({ length: 7 }, (_, row) => Array.from({ length: 7 }, (_, q) => ({ x: 26 * Math.sqrt(3) * (q - 3 + (row - 3) / 2), y: 39 * (row - 3) }))).flat().filter((p) => Math.hypot(p.x, p.y) < 95);
const BRANCHES = ["M0,95 L0,30", "M0,30 L-40,-10 M0,30 L38,-6 M0,50 L-22,20", "M-40,-10 L-62,-40 M-40,-10 L-20,-48 M38,-6 L60,-38 M38,-6 L18,-50"];
const CANOPY = Array.from({ length: 40 }, (_, i) => ({ x: Math.sin(i * 2.4) * (30 + (i % 7) * 9), y: -30 + Math.cos(i * 2.4) * (22 + (i % 5) * 8) }));

const SCENES: ReactNode[] = [
  <g key="tree">
    {BRANCHES.map((d) => (
      <path key={d} d={d} className="faint" />
    ))}
    {CANOPY.map(({ x, y }, i) => (
      <circle key={i} cx={x} cy={y} r="4" className="tint" />
    ))}
  </g>,
  <g key="leaf">
    <path d="M0,-74 C50,-46 58,22 0,70 C-58,22 -50,-46 0,-74 Z" className="tint" />
    <path d="M0,-74 L0,88" />
    {[-44, -20, 4, 28].map((y) => (
      <path key={y} d={`M0,${y + 12} L${34 - Math.abs(y + 8) * 0.25},${y - 8} M0,${y + 12} L${-34 + Math.abs(y + 8) * 0.25},${y - 8}`} />
    ))}
  </g>,
  <g key="tissue">
    {TISSUE.map(({ x, y }) => (
      <g key={`${x}${y}`}>
        <path d={hexPath(x, y, 24)} />
        <circle cx={x} cy={y} r="6" className="tint" />
      </g>
    ))}
  </g>,
  <g key="cell">
    <path d={hexPath(0, 0, 80)} strokeLinejoin="round" />
    <path d={hexPath(0, 0, 72)} className="faint" />
    <circle r="22" className="tint" />
    {ring(7, 52).map(({ x, y }, i) => (
      <ellipse key={i} cx={x} cy={y} rx="11" ry="5.5" transform={`rotate(${(i * 360) / 7 + 90} ${x} ${y})`} className="accent" />
    ))}
  </g>,
  <g key="dna" transform="rotate(-32)">
    {RUNGS.map(({ x, y }) => (
      <path key={x} d={`M${x},${y} L${x},${-y}`} className="faint" />
    ))}
    <path d={strand(1)} className="accent" />
    <path d={strand(-1)} />
  </g>,
  <g key="atom">
    {[0, 60, 120].map((turn) => (
      <g key={turn} transform={`rotate(${turn})`}>
        <ellipse rx="76" ry="27" />
        <circle cx={turn === 60 ? -76 : 76} cy="0" r="4.5" className="solid" />
      </g>
    ))}
    <circle r="7" className="solid" />
  </g>,
  <g key="nucleus">
    {NUCLEONS.map(({ x, y }, i) => (
      <circle key={i} cx={x} cy={y} r="14.5" className={i % 2 ? undefined : "tint"} />
    ))}
  </g>,
  <g key="quark">
    <circle r="72" strokeDasharray="3 7" className="faint" />
    {ring(3, 36, -Math.PI / 2).map(({ x, y }, i) => (
      <circle key={i} cx={x} cy={y} r="13" className="solid" style={{ fill: ["var(--t0)", "var(--t2)", "var(--t4)"][i] }} />
    ))}
  </g>,
  <g key="planck">
    {Array.from({ length: 9 }, (_, i) => (
      <path key={i} d={`M-90,${-80 + i * 20} Q-45,${-90 + i * 20 + (i % 3) * 10} 0,${-80 + i * 20} T90,${-80 + i * 20}`} className="faint" />
    ))}
    <path d="M0,-18 C20,-24 26,10 6,18 C-14,26 -26,-4 -14,-14 C-8,-20 -4,-17 0,-18 Z" />
  </g>,
];

const placeOf = (i: number, level: number) => (i < level ? "past" : i > level ? "ahead" : "here");

function FlatScenes() {
  const { depth } = useStage();
  const [level, setLevel] = useState(() => Math.round(depth.get()));
  useMotionValueEvent(depth, "change", (value) => setLevel(Math.round(value)));
  return (
    <svg viewBox="-110 -110 220 220" aria-hidden="true">
      {SCENES.map((scene, i) => (
        <g key={i} className="scene" data-at={placeOf(i, level)}>
          {scene}
        </g>
      ))}
    </svg>
  );
}

export function Focus({ className, children, style }: { className?: string; children?: ReactNode; style?: CSSProperties }) {
  const { flat } = useStage();
  return (
    <div className={`focus ${className ?? ""}`} style={style}>
      <div className="focus-slot" data-scope-slot>
        {flat && <FlatScenes />}
      </div>
      {children}
    </div>
  );
}

export function DepthHud({ score, lost = false }: { score: number | null; lost?: boolean }) {
  const { depth } = useStage();
  const name = useTransform(depth, (level): string => stopAt(level).name);
  const field = useTransform(depth, (level) => lengthText(fieldAt(level)));
  const next = score === null ? null : nextStop(score);
  return (
    <div className="hud" data-lost={lost || undefined}>
      <div className="hud-here">
        <motion.strong>{lost ? "No signal" : name}</motion.strong>
        <motion.span aria-label="Field of view">{field}</motion.span>
      </div>
      {score !== null && <span className="hud-next">{next ? `${next.name} in ${next.points}` : "As deep as it goes"}</span>}
    </div>
  );
}

export function JourneyStrip() {
  return (
    <ol className="strip" aria-label="The zoom, from start to the bottom">
      {STOPS.map((stop, i) => (
        <li key={stop.name}>
          <span>{stop.name}</span>
          {i > 0 && <small>{i * 100}</small>}
        </li>
      ))}
    </ol>
  );
}
