import { normalize } from "./normalize.ts";
import type { Answer, Prompt } from "./types.ts";

function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let twoBack: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, twoBack[j - 2] + 1);
      current.push(value);
      if (value < best) best = value;
    }
    if (best > limit) return limit + 1;
    twoBack = previous;
    previous = current;
  }
  return previous[b.length];
}

const digitsOf = (text: string) => text.replace(/[^0-9]/g, "");
const typosAllowed = (length: number) => (length >= 12 ? 2 : length >= 8 ? 1 : 0);

export function findAnswer(input: string, prompt: Prompt): Answer | null {
  const typed = normalize(input);
  if (!typed || (prompt.twist && !typed.startsWith(prompt.twist.toLowerCase()))) return null;
  for (const answer of prompt.answers) if (answer.keys.includes(typed)) return answer;
  const limit = typosAllowed(typed.length);
  if (limit === 0) return null;
  const digits = digitsOf(typed);
  let found: Answer | null = null;
  let closest = limit + 1;
  for (const answer of prompt.answers) {
    for (const key of answer.keys) {
      const allowed = Math.min(limit, typosAllowed(key.length));
      if (allowed === 0 || digitsOf(key) !== digits) continue;
      const distance = editDistance(typed, key, allowed);
      if (distance <= allowed && distance < closest) {
        closest = distance;
        found = answer;
      }
    }
  }
  return found;
}

type Rows = [Int32Array, Int32Array, Int32Array];

const rowsFor = (length: number): Rows => [new Int32Array(length + 1), new Int32Array(length + 1), new Int32Array(length + 1)];

function prefixDistance(typed: string, key: string, limit: number, rows: Rows): number {
  const beyond = limit + 1;
  if (typed.length - key.length > limit) return beyond;
  let [twoBack, previous, current] = rows;
  for (let j = 0; j <= key.length; j++) previous[j] = j <= limit ? j : beyond;
  for (let i = 1; i <= typed.length; i++) {
    current.fill(beyond, 0, key.length + 1);
    current[0] = i <= limit ? i : beyond;
    let best = current[0];
    for (let j = Math.max(1, i - limit); j <= Math.min(key.length, i + limit); j++) {
      const cost = typed[i - 1] === key[j - 1] ? 0 : 1;
      let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && typed[i - 1] === key[j - 2] && typed[i - 2] === key[j - 1]) value = Math.min(value, twoBack[j - 2] + 1);
      current[j] = Math.min(value, beyond);
      if (current[j] < best) best = current[j];
    }
    if (best > limit) return beyond;
    [twoBack, previous, current] = [previous, current, twoBack];
  }
  let best = beyond;
  for (let j = 0; j <= key.length; j++) if (previous[j] < best) best = previous[j];
  return best;
}

const SUGGEST_FROM = 3;
const ANY_PREFIX_FROM = 5;
const SHORT_SHARE = 0.5;
const suggestTypos = (length: number) => (length >= 13 ? 3 : length >= 8 ? 2 : length >= ANY_PREFIX_FROM ? 1 : 0);

export function suggest(input: string, prompt: Prompt): Answer | null {
  const typed = normalize(input);
  if (typed.length < SUGGEST_FROM || (prompt.twist && !typed.startsWith(prompt.twist.toLowerCase()))) return null;
  if (prompt.answers.some((answer) => answer.keys.includes(typed))) return null;
  const limit = suggestTypos(typed.length);
  const digits = digitsOf(typed);
  let closest: Answer | null = null;
  let closestDistance = limit + 1;
  const rows = rowsFor(Math.max(0, ...prompt.answers.flatMap((answer) => answer.keys.map((key) => key.length))));
  for (const answer of prompt.answers) {
    for (const key of answer.keys) {
      if (digits && digitsOf(key) !== digits) continue;
      if (typed.length < ANY_PREFIX_FROM && typed.length < key.length * SHORT_SHARE) continue;
      const distance = prefixDistance(typed, key, limit, rows);
      if (distance < closestDistance) {
        closest = answer;
        closestDistance = distance;
      }
    }
  }
  return closest;
}
