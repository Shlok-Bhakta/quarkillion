export const TIERS = [
  { emoji: "🍃", name: "Leaf", scale: "10 cm", meters: "10⁻¹ m", points: 10 },
  { emoji: "🦠", name: "Cell", scale: "10 µm", meters: "10⁻⁵ m", points: 20 },
  { emoji: "🧬", name: "DNA", scale: "2 nm", meters: "10⁻⁹ m", points: 35 },
  { emoji: "⚛️", name: "Atom", scale: "100 pm", meters: "10⁻¹⁰ m", points: 55 },
  { emoji: "💥", name: "Nucleus", scale: "10 fm", meters: "10⁻¹⁴ m", points: 80 },
  { emoji: "✨", name: "Quark", scale: "1 am", meters: "10⁻¹⁸ m", points: 100 },
] as const;

export const MISS = { emoji: "⬛", name: "Out of focus", points: 0 } as const;
export const PROMPTS_PER_DAY = 7;
export const MAX_SCORE = PROMPTS_PER_DAY * TIERS[TIERS.length - 1].points;

const SHARE_OF_ANSWERS = [0.06, 0.16, 0.32, 0.54, 0.77];

export function tierBounds(count: number): number[] {
  return SHARE_OF_ANSWERS.map((share, k) => {
    const byShare = share * count;
    const byOrder = Math.pow(count, (k + 1) / 6);
    return Math.max(k + 1, Math.round(Math.sqrt(byShare * byOrder)));
  });
}

export function tierOfRank(rank: number, count: number): number {
  const bounds = tierBounds(count);
  const tier = bounds.findIndex((bound) => rank <= bound);
  return tier === -1 ? TIERS.length - 1 : tier;
}

export const pointsOf = (tier: number | null) => (tier === null ? MISS.points : TIERS[tier].points);
export const emojiOf = (tier: number | null) => (tier === null ? MISS.emoji : TIERS[tier].emoji);
export const scoreOf = (tiers: (number | null)[]) => tiers.reduce<number>((total, tier) => total + pointsOf(tier), 0);
