import { describe, expect, test } from "vitest";
import { buildAnswers } from "../shared/build.ts";
import { PROMPTS_PER_DAY } from "../shared/tiers.ts";
import type { Day, RawAnswer } from "../shared/types.ts";
import { guess, isDone, newGame, skip, statsOn, tiersOf, TRIES, triesLeft, wikiUrl } from "./game.ts";

const raw = (label: string, links: number): RawAnswer => ({ id: label, label, links, title: label, aliases: [] });
const answers = buildAnswers(
  Array.from({ length: 30 }, (_, i) => raw(`answer ${i + 1}`, 100 - i)),
  {},
);
const day: Day = {
  day: "2026-12-01",
  number: 1,
  prompts: Array.from({ length: PROMPTS_PER_DAY }, (_, i) => ({ key: `p${i}`, field: "cs", text: "Name one", twist: null, answers })),
};

describe("a game", () => {
  test("a right answer scores its tier and moves on", () => {
    const game = guess(newGame(), day, "Answer 30");
    expect(game.outcomes).toEqual([{ label: "answer 30", tier: 5, rank: 30, wiki: "answer 30" }]);
    expect(game.misses).toBe(0);
  });

  test("an answer that isn't on the list costs a try, and the last try loses the prompt", () => {
    let game = guess(newGame(), day, "nope");
    expect(game.outcomes).toHaveLength(0);
    expect(triesLeft(game)).toBe(TRIES - 1);
    game = guess(game, day, "still no");
    game = guess(game, day, "no");
    expect(game.outcomes).toEqual([{ label: null, tier: null, rank: null, wiki: null }]);
    expect(triesLeft(game)).toBe(TRIES);
  });

  test("a right answer after a miss resets the tries", () => {
    const game = guess(guess(newGame(), day, "nope"), day, "answer 1");
    expect(tiersOf(game)).toEqual([0]);
    expect(triesLeft(game)).toBe(TRIES);
  });

  test("seven prompts finish it, and nothing counts after that", () => {
    let game = newGame();
    for (let i = 0; i < PROMPTS_PER_DAY; i++) game = i % 2 ? skip(game) : guess(game, day, "answer 1");
    expect(isDone(game)).toBe(true);
    expect(guess(game, day, "answer 2")).toBe(game);
    expect(skip(game)).toBe(game);
    expect(tiersOf(game)).toEqual([0, null, 0, null, 0, null, 0]);
  });
});

describe("stats", () => {
  test("a streak counts back from today, or from yesterday before today is played", () => {
    const history = { "2026-12-01": 300, "2026-12-02": 420, "2026-12-03": 150, "2026-12-05": 500 };
    expect(statsOn("2026-12-03", history)).toEqual({ played: 4, streak: 3, best: 500 });
    expect(statsOn("2026-12-04", history).streak).toBe(3);
    expect(statsOn("2026-12-05", history).streak).toBe(1);
    expect(statsOn("2026-12-07", history).streak).toBe(0);
    expect(statsOn("2026-12-01", {})).toEqual({ played: 0, streak: 0, best: 0 });
  });
});

test("Wikipedia links keep odd titles intact", () => {
  expect(wikiUrl("C++")).toBe("https://en.wikipedia.org/wiki/C%2B%2B");
  expect(wikiUrl("Zorn's lemma")).toBe("https://en.wikipedia.org/wiki/Zorn's_lemma");
});
