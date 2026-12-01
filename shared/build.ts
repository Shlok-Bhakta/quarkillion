import { keysFor, namesSomething, normalize, withoutParenthetical } from "./normalize.ts";
import { rarityOf, tierOfRarity } from "./tiers.ts";
import type { Answer, CatalogEntry, Day, PackedAnswer, PackedDay, RawAnswer } from "./types.ts";

export const MIN_ANSWERS = 20;
export const MIN_ANSWERS_FOR_LETTER = 15;

type Naming = Pick<CatalogEntry, "strip" | "surname" | "titles">;

const displayOf = (raw: RawAnswer, naming: Naming) => (naming.titles && raw.title ? withoutParenthetical(raw.title) : raw.label);
const looksLikeId = (label: string) => /^Q\d+$/.test(label);

export function mergeDuplicates(rows: RawAnswer[], naming: Naming = {}): RawAnswer[] {
  const byName = new Map<string, RawAnswer>();
  for (const row of rows) {
    if (looksLikeId(row.label)) continue;
    const name = normalize(displayOf(row, naming));
    if (!namesSomething(name)) continue;
    const seen = byName.get(name);
    if (!seen) {
      byName.set(name, { ...row, aliases: [...row.aliases] });
      continue;
    }
    const [keep, drop] = row.links > seen.links ? [row, seen] : [seen, row];
    byName.set(name, { ...keep, aliases: [...new Set([...keep.aliases, ...drop.aliases, drop.label])] });
  }
  return [...byName.values()].sort((a, b) => b.links - a.links || displayOf(a, naming).localeCompare(displayOf(b, naming), "en"));
}

export function lettersWithEnough(rows: RawAnswer[], naming: Naming = {}): string[] {
  const counts = new Map<string, number>();
  for (const row of mergeDuplicates(rows, naming)) {
    const letter = normalize(displayOf(row, naming))[0];
    if (letter && /[a-z]/.test(letter)) counts.set(letter, (counts.get(letter) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count >= MIN_ANSWERS_FOR_LETTER).map(([letter]) => letter).sort();
}

export function buildAnswers(rows: RawAnswer[], entry: Naming, letter: string | null = null): Answer[] {
  const merged = mergeDuplicates(rows, entry).filter((row) => !letter || normalize(displayOf(row, entry)).startsWith(letter));
  const claimed = new Set(merged.map((row) => normalize(displayOf(row, entry))));
  let rank = 0;
  const ranked = merged.map((row, i): Answer => {
    if (i === 0 || row.links !== merged[i - 1].links) rank = i + 1;
    const label = displayOf(row, entry);
    const own = normalize(label);
    const others = keysFor([label, row.label, ...(row.title ? [row.title] : []), ...row.aliases], entry).filter(
      (key) => !claimed.has(key) && (!letter || key.startsWith(letter)),
    );
    for (const key of others) claimed.add(key);
    return { label, tier: 0, rank, wiki: row.title, keys: [own, ...others], links: row.links };
  });
  return ranked.map((answer) => ({ ...answer, tier: tierOfRarity(rarityOf(answer.rank, ranked)) }));
}

const packWiki = (answer: Answer) => (answer.wiki === null ? "" : answer.wiki === answer.label ? "=" : answer.wiki);
const unpackWiki = (label: string, wiki: string) => (wiki === "" ? null : wiki === "=" ? label : wiki);

export function pack(day: Day): PackedDay {
  return {
    ...day,
    prompts: day.prompts.map((prompt) => ({
      ...prompt,
      answers: prompt.answers.map((a): PackedAnswer => [a.label, a.tier, a.rank, packWiki(a), ...a.keys]),
      ...(prompt.answers.every((a) => a.links !== undefined) ? { fame: prompt.answers.map((a) => a.links!) } : {}),
    })),
  };
}

export function unpack(packed: PackedDay): Day {
  return {
    ...packed,
    prompts: packed.prompts.map(({ fame, ...prompt }) => ({
      ...prompt,
      answers: prompt.answers.map(([label, tier, rank, wiki, ...keys], i) => ({
        label,
        tier,
        rank,
        wiki: unpackWiki(label, wiki),
        keys,
        ...(fame ? { links: fame[i] } : {}),
      })),
    })),
  };
}
