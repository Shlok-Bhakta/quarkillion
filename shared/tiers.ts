import type { Answer } from "./types.ts";

export const TIERS = [
  { emoji: "🍃", name: "Leaf", scale: "10 cm", verdict: "Surface level", points: 10 },
  { emoji: "🦠", name: "Cell", scale: "10 µm", verdict: "Common knowledge", points: 20 },
  { emoji: "🧬", name: "DNA", scale: "2 nm", verdict: "Solid pick", points: 35 },
  { emoji: "⚛️", name: "Atom", scale: "100 pm", verdict: "Nice pull", points: 55 },
  { emoji: "💥", name: "Nucleus", scale: "10 fm", verdict: "Deep cut", points: 80 },
  { emoji: "✨", name: "Quark", scale: "1 am", verdict: "Galaxy brain", points: 100 },
  { emoji: "🌌", name: "Planck", scale: "10⁻³⁵ m", verdict: "One in a quarkillion", points: 150 },
] as const;

export const QUARK = 5;
export const PLANCK = 6;

export const MISS = { emoji: "⬛", name: "Out of focus", verdict: "Out of focus", points: 0 } as const;
export const PROMPTS_PER_DAY = 7;
export const MAX_SCORE = PROMPTS_PER_DAY * TIERS[TIERS.length - 1].points;

const TIER_CUTOFFS = [50, 25, 12, 5, 1.5];

export function tierOfRarity(rarity: number): number {
  const tier = TIER_CUTOFFS.findIndex((cutoff) => rarity > cutoff);
  return tier === -1 ? QUARK : tier;
}

export function isRarest(answer: Answer, answers: Answer[]): boolean {
  if (answers.some((a) => a.links === undefined)) return answer.rank === answers.length;
  return answers.every((a) => a.links! >= answer.links!);
}

export const tierOf = (answer: Answer, answers: Answer[]) => (isRarest(answer, answers) ? PLANCK : answer.tier);

export const pointsOf = (tier: number | null) => (tier === null ? MISS.points : TIERS[tier].points);
export const emojiOf = (tier: number | null) => (tier === null ? MISS.emoji : TIERS[tier].emoji);
export const scoreOf = (tiers: (number | null)[]) => tiers.reduce<number>((total, tier) => total + pointsOf(tier), 0);

export const RECALL_POWER = 3;

export function rarityOf(rank: number, answers: Answer[]): number {
  const mine = answers.find((answer) => answer.rank === rank)?.links;
  if (mine === undefined || answers.some((answer) => answer.links === undefined)) return ((answers.length - rank + 1) / answers.length) * 100;
  let total = 0;
  let deeper = Math.pow(mine, RECALL_POWER);
  for (const answer of answers) {
    const recall = Math.pow(answer.links!, RECALL_POWER);
    total += recall;
    if (answer.links! < mine) deeper += recall;
  }
  return total > 0 ? (deeper / total) * 100 : 100;
}

export function percentText(percent: number): string {
  if (percent >= 1) return `${Math.ceil(percent)}%`;
  return `${Math.max(0.1, Math.ceil(percent * 10) / 10).toFixed(1)}%`;
}
