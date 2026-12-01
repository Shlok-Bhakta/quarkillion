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
