import type { ReactNode } from "react";
import { TIERS } from "../shared/tiers.ts";

const TICKS = Array.from({ length: 72 }, (_, i) => i * 5);
const HELIX = Array.from({ length: 41 }, (_, i) => {
  const x = -90 + i * 4.5;
  const y = 24 * Math.sin((x / 90) * Math.PI * 2);
  return { x, y };
});
const strand = (flip: 1 | -1) => HELIX.map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(1)},${(flip * y).toFixed(1)}`).join(" ");
const RUNGS = HELIX.filter((_, i) => i % 2 === 1 && Math.abs(HELIX[i].y) > 5);
const NUCLEONS = [
  { x: 0, y: 0, proton: true },
  ...Array.from({ length: 6 }, (_, i) => ({ x: 27 * Math.cos((i * Math.PI) / 3), y: 27 * Math.sin((i * Math.PI) / 3), proton: i % 2 === 1 })),
  ...Array.from({ length: 6 }, (_, i) => ({
    x: 48 * Math.cos((i * Math.PI) / 3 + Math.PI / 6),
    y: 48 * Math.sin((i * Math.PI) / 3 + Math.PI / 6),
    proton: i % 2 === 0,
  })),
];
const QUARKS = [
  { x: 0, y: -36, name: "u", color: "var(--t0)" },
  { x: 32, y: 22, name: "u", color: "var(--t2)" },
  { x: -32, y: 22, name: "d", color: "var(--t4)" },
];

function gluon(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const steps = 10;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = 0.24 + (0.52 * i) / steps;
    const swing = i === 0 || i === steps ? 0 : i % 2 ? 5 : -5;
    return `${(from.x + dx * t + (-dy / length) * swing).toFixed(1)},${(from.y + dy * t + (dx / length) * swing).toFixed(1)}`;
  });
  return `M${points.join(" L")}`;
}

const SCENES: ReactNode[] = [
  <g key="leaf">
    <path d="M0,-74 C50,-46 58,22 0,70 C-58,22 -50,-46 0,-74 Z" className="tint" />
    <path d="M0,-74 L0,88" />
    {[-44, -20, 4, 28].map((y) => (
      <path key={y} d={`M0,${y + 12} L${34 - Math.abs(y + 8) * 0.25},${y - 8} M0,${y + 12} L${-34 + Math.abs(y + 8) * 0.25},${y - 8}`} />
    ))}
  </g>,
  <g key="cell">
    <path d="M70,0 L35,61 L-35,61 L-70,0 L-35,-61 L35,-61 Z" strokeLinejoin="round" />
    <path d="M61,0 L30.5,53 L-30.5,53 L-61,0 L-30.5,-53 L30.5,-53 Z" strokeLinejoin="round" className="faint" />
    <ellipse cx="20" cy="14" rx="27" ry="21" className="faint" />
    <circle cx="-22" cy="-14" r="17" className="tint" />
    <circle cx="-25" cy="-17" r="5" className="solid" />
    {[
      [26, -32, 20],
      [-30, 26, -30],
      [-4, 40, 10],
      [38, -12, 70],
    ].map(([x, y, turn]) => (
      <ellipse key={`${x}${y}`} cx={x} cy={y} rx="9" ry="4.5" transform={`rotate(${turn} ${x} ${y})`} />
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
    <circle r="9" className="solid" />
  </g>,
  <g key="nucleus">
    {NUCLEONS.map(({ x, y, proton }) => (
      <circle key={`${x}${y}`} cx={x} cy={y} r="14.5" className={proton ? "tint" : undefined} />
    ))}
  </g>,
  <g key="quark">
    <circle r="72" strokeDasharray="3 7" className="faint" />
    {QUARKS.map((quark, i) => (
      <path key={i} d={gluon(quark, QUARKS[(i + 1) % QUARKS.length])} className="faint" />
    ))}
    {QUARKS.map((quark, i) => (
      <g key={i}>
        <circle cx={quark.x} cy={quark.y} r="14" style={{ fill: quark.color, stroke: "none" }} />
        <text x={quark.x} y={quark.y + 6} textAnchor="middle" className="glyph">
          {quark.name}
        </text>
      </g>
    ))}
  </g>,
];

export function Scope({ level, lost = false }: { level: number; lost?: boolean }) {
  return (
    <div className="scope" data-level={level} data-lost={lost || undefined} style={{ "--tier": `var(--t${level})` } as React.CSSProperties}>
      <svg viewBox="-110 -110 220 220" role="img" aria-label={lost ? "Out of focus" : `${TIERS[level].name}, ${TIERS[level].scale}`}>
        <circle r="96" className="well" />
        <g className="ticks">
          {TICKS.map((turn) => (
            <path key={turn} d={turn % 30 === 0 ? "M0,-108 L0,-98" : "M0,-104 L0,-99"} transform={`rotate(${turn})`} />
          ))}
        </g>
        <clipPath id="eyepiece">
          <circle r="96" />
        </clipPath>
        <g clipPath="url(#eyepiece)">
          {SCENES.map((scene, i) => (
            <g key={i} className="scene" data-at={i < level ? "past" : i > level ? "ahead" : "here"}>
              {scene}
            </g>
          ))}
        </g>
        <circle r="96" className="rim" />
      </svg>
      <ol className="ladder">
        {TIERS.map((tier, i) => (
          <li key={tier.name} data-at={i < level ? "past" : i > level ? "ahead" : "here"} style={{ "--tier": `var(--t${i})` } as React.CSSProperties}>
            <span className="rung-name">{tier.name}</span>
            <span className="rung-scale">{tier.scale}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
