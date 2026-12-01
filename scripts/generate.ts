import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { buildAnswers, lettersWithEnough, MIN_ANSWERS, pack } from "../shared/build.ts";
import { addDays, dayNumber, utcDay } from "../shared/days.ts";
import { findAnswer } from "../shared/match.ts";
import { randomFrom, seedOf } from "../shared/random.ts";
import { fits, leastRecentFirst, MAX_TWISTS } from "../shared/select.ts";
import { PROMPTS_PER_DAY } from "../shared/tiers.ts";
import type { CatalogEntry, PackedDay, Prompt } from "../shared/types.ts";
import { fetchAnswers, readCatalog } from "./wikidata.ts";

const DAYS = new URL("../public/days/", import.meta.url);
const DAYS_AHEAD = 2;
const DAYS_BEHIND = 1;
const TWIST_CHANCE = 0.5;
const PAUSE_MS = 2000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const fileOf = (day: string) => new URL(`${day}.json`, DAYS);

async function writtenDays(): Promise<string[]> {
  await mkdir(DAYS, { recursive: true });
  return (await readdir(DAYS))
    .filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/.test(name))
    .map((name) => name.slice(0, 10))
    .sort();
}

async function lastUsedBefore(day: string, days: string[]): Promise<Map<string, number>> {
  const lastUsed = new Map<string, number>();
  for (const earlier of days.filter((d) => d < day)) {
    const saved = JSON.parse(await readFile(fileOf(earlier), "utf8")) as PackedDay;
    for (const prompt of saved.prompts) lastUsed.set(prompt.key, saved.number);
  }
  return lastUsed;
}

async function promptFor(entry: CatalogEntry, random: () => number, twistsLeft: number): Promise<Prompt | null> {
  const rows = await fetchAnswers(entry);
  await sleep(PAUSE_MS);
  const all = buildAnswers(rows, entry);
  const whole: Prompt = { key: entry.key, field: entry.field, text: entry.prompt, twist: null, answers: all };
  if (all.length < MIN_ANSWERS || entry.expect?.some((expected) => !findAnswer(expected, whole))) return null;
  const letters = lettersWithEnough(rows, entry);
  const wantsTwist = random() < TWIST_CHANCE;
  const letter = letters[Math.floor(random() * letters.length)];
  if (entry.letters && wantsTwist && twistsLeft > 0 && letter) {
    return { key: entry.key, field: entry.field, text: entry.prompt, twist: letter.toUpperCase(), answers: buildAnswers(rows, entry, letter) };
  }
  return whole;
}

async function generate(day: string, catalog: CatalogEntry[], days: string[]) {
  const random = randomFrom(seedOf(`quarkillion:${day}`));
  const order = leastRecentFirst(catalog, await lastUsedBefore(day, days), random);
  const chosen: CatalogEntry[] = [];
  const prompts: Prompt[] = [];
  for (const entry of order) {
    if (prompts.length === PROMPTS_PER_DAY) break;
    if (!fits(entry, chosen)) continue;
    try {
      const twistsLeft = MAX_TWISTS - prompts.filter((p) => p.twist).length;
      const prompt = await promptFor(entry, random, twistsLeft);
      if (!prompt) {
        console.log(`  skipped ${entry.key}: too few answers, or an expected one is missing`);
        continue;
      }
      chosen.push(entry);
      prompts.push(prompt);
      console.log(`  ${entry.key}${prompt.twist ? ` (${prompt.twist})` : ""}: ${prompt.answers.length} answers`);
    } catch (error) {
      console.log(`  skipped ${entry.key}: ${error instanceof Error ? error.message : error}`);
    }
  }
  if (prompts.length < PROMPTS_PER_DAY) throw new Error(`Only ${prompts.length} prompts could be built for ${day}`);
  await writeFile(fileOf(day), JSON.stringify(pack({ day, number: dayNumber(day), prompts })));
}

const today = utcDay(new Date());
const catalog = await readCatalog();
for (let offset = -DAYS_BEHIND; offset <= DAYS_AHEAD; offset++) {
  const day = addDays(today, offset);
  const days = await writtenDays();
  if (dayNumber(day) < 1 || days.includes(day)) continue;
  console.log(`${day} (#${dayNumber(day)})`);
  await generate(day, catalog, days);
}
const days = await writtenDays();
await writeFile(new URL("index.json", DAYS), JSON.stringify({ first: days[0], last: days[days.length - 1] }));
