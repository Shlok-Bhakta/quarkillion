import { shuffled } from "./random.ts";
import type { CatalogEntry } from "./types.ts";

export const MAX_PER_FIELD = 2;
export const MAX_PEOPLE = 1;
export const MAX_TWISTS = 1;

export function leastRecentFirst(catalog: CatalogEntry[], lastUsed: Map<string, number>, random: () => number): CatalogEntry[] {
  const never = Number.NEGATIVE_INFINITY;
  return shuffled(catalog, random).sort((a, b) => (lastUsed.get(a.key) ?? never) - (lastUsed.get(b.key) ?? never));
}

export function fits(entry: CatalogEntry, chosen: CatalogEntry[]): boolean {
  if (chosen.some((c) => c.key === entry.key)) return false;
  if (chosen.filter((c) => c.field === entry.field).length >= MAX_PER_FIELD) return false;
  if (entry.people && chosen.filter((c) => c.people).length >= MAX_PEOPLE) return false;
  return true;
}
