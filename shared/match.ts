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

const SUGGESTIONS = 3;
const PREFIX_SHARE = 0.6;
const suggestTypos = (length: number) => (length >= 14 ? 3 : length >= 8 ? 2 : length >= 5 ? 1 : 0);

export function suggest(input: string, prompt: Prompt): Answer[] {
  const typed = normalize(input);
  if (typed.length < 4 || (prompt.twist && !typed.startsWith(prompt.twist.toLowerCase()))) return [];
  const limit = suggestTypos(typed.length);
  const digits = digitsOf(typed);
  const found: { answer: Answer; distance: number }[] = [];
  for (const answer of prompt.answers) {
    let best = Number.POSITIVE_INFINITY;
    for (const key of answer.keys) {
      if (key === typed) {
        best = Number.POSITIVE_INFINITY;
        break;
      }
      if (digitsOf(key) !== digits) continue;
      if (key.startsWith(typed) && typed.length >= key.length * PREFIX_SHARE) best = Math.min(best, 0.5);
      else if (limit > 0) {
        const distance = editDistance(typed, key, limit);
        if (distance <= limit) best = Math.min(best, distance);
      }
    }
    if (best <= limit || best === 0.5) found.push({ answer, distance: best });
    if (answer.keys.includes(typed)) return [];
  }
  return found
    .sort((a, b) => a.distance - b.distance || a.answer.rank - b.answer.rank)
    .slice(0, SUGGESTIONS)
    .map(({ answer }) => answer);
}
