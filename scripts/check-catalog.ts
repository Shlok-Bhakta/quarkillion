import { buildAnswers, MIN_ANSWERS, lettersWithEnough } from "../shared/build.ts";
import { findAnswer } from "../shared/match.ts";
import { TIERS, tierBounds } from "../shared/tiers.ts";
import { cachedAnswers, readCatalog } from "./wikidata.ts";

const only = new Set(process.argv.slice(2));
const catalog = (await readCatalog()).filter((entry) => only.size === 0 || only.has(entry.key));
const seen = new Set<string>();
let failed = 0;

for (const entry of catalog) {
  if (seen.has(entry.key)) {
    console.log(`✗ ${entry.key}: listed twice`);
    failed++;
  }
  seen.add(entry.key);
  try {
    const rows = await cachedAnswers(entry, ".cache");
    const answers = buildAnswers(rows, entry);
    const prompt = { key: entry.key, field: entry.field, text: entry.prompt, twist: null, answers };
    const missing = (entry.expect ?? []).filter((expected) => !findAnswer(expected, prompt));
    const ok = answers.length >= MIN_ANSWERS && missing.length === 0;
    if (!ok) failed++;
    const sample = (tier: number) =>
      answers
        .filter((a) => a.tier === tier)
        .slice(0, 7)
        .map((a) => a.label)
        .join(", ");
    console.log(`${ok ? "✓" : "✗"} ${entry.key} [${entry.field}] "${entry.prompt}" ${answers.length} answers, tiers at ${tierBounds(answers.length).join("/")}`);
    for (let tier = 0; tier < TIERS.length; tier++) console.log(`    ${TIERS[tier].emoji} ${sample(tier)}`);
    console.log(`    letters: ${lettersWithEnough(rows, entry).join("")}`);
    for (const expected of entry.expect ?? []) {
      const found = findAnswer(expected, prompt);
      console.log(found ? `    "${expected}" is ${found.label}, ${TIERS[found.tier].emoji} #${found.rank}` : `    ✗ "${expected}" isn't accepted`);
    }
  } catch (error) {
    failed++;
    console.log(`✗ ${entry.key}: ${error instanceof Error ? error.message : error}`);
  }
}

console.log(`${catalog.length - failed}/${catalog.length} prompts are playable`);
process.exitCode = failed && only.size === 0 ? 1 : 0;
