import { scoreOf } from "../shared/tiers.ts";

export const STOPS = [
  { name: "Tree", field: 14 },
  { name: "Leaf", field: 0.12 },
  { name: "Leaf cells", field: 2e-3 },
  { name: "Cell", field: 6e-5 },
  { name: "DNA", field: 1.2e-8 },
  { name: "Atom", field: 4e-10 },
  { name: "Nucleus", field: 3e-14 },
  { name: "Quark", field: 1e-18 },
  { name: "Planck", field: 1.6e-35 },
] as const;

export const DEEPEST = STOPS.length - 1;
export const POINTS_PER_STOP = 100;

const clampLevel = (level: number) => Math.min(DEEPEST, Math.max(0, level));

export const depthOf = (tiers: (number | null)[]) => clampLevel(scoreOf(tiers) / POINTS_PER_STOP);
const stopIndex = (level: number) => Math.floor(clampLevel(level) + 0.001);
export const stopAt = (level: number) => STOPS[Math.min(DEEPEST, stopIndex(level))];
export const nextStopAt = (level: number) => STOPS[Math.min(DEEPEST, stopIndex(level) + 1)];
export const towardNext = (level: number) => (level >= DEEPEST ? 1 : clampLevel(level) - stopIndex(level));

export function fieldAt(level: number): number {
  const at = clampLevel(level);
  const from = Math.min(DEEPEST - 1, Math.floor(at));
  const share = at - from;
  return 10 ** ((1 - share) * Math.log10(STOPS[from].field) + share * Math.log10(STOPS[from + 1].field));
}

const UNITS = [
  { size: 1, name: "m" },
  { size: 1e-2, name: "cm" },
  { size: 1e-3, name: "mm" },
  { size: 1e-6, name: "µm" },
  { size: 1e-9, name: "nm" },
  { size: 1e-12, name: "pm" },
  { size: 1e-15, name: "fm" },
  { size: 1e-18, name: "am" },
];

const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";

export function lengthText(meters: number): string {
  if (meters < 1e-18 * 0.9995) {
    const power = Math.floor(Math.log10(meters));
    const mantissa = meters / 10 ** power;
    return `${mantissa.toFixed(1)}×10⁻${String(-power).replace(/\d/g, (d) => SUPERSCRIPT[Number(d)])} m`;
  }
  const unit = UNITS.find(({ size }) => meters >= size * 0.9995) ?? UNITS[UNITS.length - 1];
  const value = meters / unit.size;
  return `${value.toFixed(value >= 99.95 ? 0 : value >= 9.995 ? 1 : 2)} ${unit.name}`;
}
