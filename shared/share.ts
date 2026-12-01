import { emojiOf, scoreOf } from "./tiers.ts";

export const SITE_URL = "https://shlok-bhakta.github.io/quarkillion";

export function shareText(number: number, tiers: (number | null)[]): string {
  return `Quarkillion #${number} 🔬\n${scoreOf(tiers)}\n\n${tiers.map(emojiOf).join("")}\n\n${SITE_URL}`;
}
