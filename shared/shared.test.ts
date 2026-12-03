import { describe, expect, test } from "vitest";
import { buildAnswers, lettersWithEnough, mergeDuplicates, pack, unpack } from "./build.ts";
import { addDays, dayNumber, dayOfNumber, localDay } from "./days.ts";
import { findAnswer, suggest } from "./match.ts";
import { keysFor, normalize } from "./normalize.ts";
import { randomFrom, seedOf } from "./random.ts";
import { fits, leastRecentFirst } from "./select.ts";
import { shareText } from "./share.ts";
import { percentText, QUARK, rarityOf, scoreOf, tierOfRarity, TIERS } from "./tiers.ts";
import type { CatalogEntry, Prompt, RawAnswer } from "./types.ts";

const raw = (label: string, links: number, aliases: string[] = [], title: string | null = label): RawAnswer => ({ id: label, label, links, title, aliases });
const promptOf = (rows: RawAnswer[], entry: Pick<CatalogEntry, "strip" | "surname"> = {}): Prompt => ({
  key: "test",
  field: "cs",
  text: "Name a test",
  twist: null,
  answers: buildAnswers(rows, entry),
});

const SORTS = [
  raw("quicksort", 58, ["partition-exchange sort"], "Quicksort"),
  raw("bubble sort", 56, ["bubblesort", "sinking sort"], "Bubble sort"),
  raw("merge sort", 50, [], "Merge sort"),
  raw("merge sort", 1, ["mergesort"], null),
  raw("insertion sort", 47),
  raw("bogosort", 30, ["stupid sort"]),
  raw("Stalin sort", 2, [], null),
];

describe("normalize", () => {
  test("case, accents, spaces and punctuation don't matter", () => {
    expect(normalize("  Schrödinger's  Cat ")).toBe("schrodingerscat");
    expect(normalize("The Hubble Space-Telescope")).toBe("hubblespacetelescope");
    expect(normalize("R&D")).toBe("randd");
  });

  test("Greek letters are kept, and a key of symbols alone names nothing", () => {
    expect(normalize("μ+")).not.toBe(normalize("τ+"));
    expect(normalize("Ω")).toBe("ω");
    expect(keysFor(["antimuon", "+", "μ+"])).toEqual(["antimuon", "μ+"]);
  });

  test("C, C++ and C# stay different answers", () => {
    expect(new Set([normalize("C"), normalize("C++"), normalize("C#")]).size).toBe(3);
  });

  test("keys cover the bare name, the name without its category word, and a surname", () => {
    expect(keysFor(["bubble sort"], { strip: ["sort"] })).toEqual(["bubblesort", "bubble"]);
    expect(keysFor(["C (programming language)"])).toContain("c");
    expect(keysFor(["Kruskal's algorithm"], { strip: ["algorithm"] })).toEqual(["kruskalsalgorithm", "kruskals", "kruskal"]);
    expect(keysFor(["Barbara Liskov"], { surname: true })).toContain("liskov");
    expect(keysFor(["Plato"], { surname: true })).toEqual(["plato"]);
  });
});

describe("tiers", () => {
  test("the depth is read off the rarity, so the verdict and the percent agree", () => {
    expect([100, 51, 50, 26, 25, 13, 12, 6, 5, 2, 1.5, 0.1].map(tierOfRarity)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });

  test("a less famous answer never scores lower, and the list spans every depth", () => {
    const answers = buildAnswers(
      Array.from({ length: 120 }, (_, i) => raw(`answer ${i}`, Math.round(300 / (1 + i * 0.4)))),
      {},
    );
    const tiers = answers.map((a) => a.tier);
    expect(tiers).toEqual([...tiers].sort((a, b) => a - b));
    expect(tiers[0]).toBe(0);
    expect(tiers[tiers.length - 1]).toBe(QUARK);
    expect(new Set(tiers).size).toBe(QUARK + 1);
  });

  test("rarity is the share of guesses that would go as deep, with recall growing as fame cubed", () => {
    const answers = buildAnswers([raw("a", 50), raw("b", 30), raw("c", 15), raw("d", 4), raw("e", 1)], {});
    expect(rarityOf(1, answers)).toBe(100);
    expect(rarityOf(3, answers)).toBeCloseTo((100 * (15 ** 3 + 4 ** 3 + 1)) / (50 ** 3 + 30 ** 3 + 15 ** 3 + 4 ** 3 + 1));
    expect(rarityOf(5, answers)).toBeLessThan(0.001);
    expect(percentText(rarityOf(5, answers))).toBe("0.1%");
    const tied = buildAnswers([raw("a", 50), ...Array.from({ length: 40 }, (_, i) => raw(`t${i}`, 10))], {});
    expect(rarityOf(2, tied)).toBeCloseTo((100 * 10 ** 3) / (50 ** 3 + 40 * 10 ** 3));
    const old = answers.map(({ links: _, ...rest }) => rest);
    expect(rarityOf(5, old)).toBe(20);
    expect(percentText(100)).toBe("100%");
    expect(percentText(6.2)).toBe("7%");
    expect(percentText(0.13)).toBe("0.2%");
    expect(percentText(0.01)).toBe("0.1%");
    expect(percentText(1)).toBe("1%");
  });

  test("a miss scores nothing", () => {
    expect(scoreOf([0, null, 5])).toBe(TIERS[0].points + TIERS[5].points);
  });
});

describe("building a prompt's answers", () => {
  test("two entries for the same thing merge and keep the higher fame", () => {
    const merged = mergeDuplicates(SORTS);
    expect(merged.filter((row) => row.label === "merge sort")).toHaveLength(1);
    expect(merged.find((row) => row.label === "merge sort")).toMatchObject({ links: 50, aliases: expect.arrayContaining(["mergesort"]) });
  });

  test("an entry named with symbols alone isn't an answer", () => {
    expect(buildAnswers([raw("+", 9), raw("proton", 5, ["p+"])], {}).map((a) => a.label)).toEqual(["proton"]);
  });

  test("answers are ranked by fame and ties share a rank", () => {
    const answers = buildAnswers([raw("a", 9), raw("b", 5), raw("c", 5), raw("d", 1)], {});
    expect(answers.map((a) => [a.label, a.rank])).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 2],
      ["d", 4],
    ]);
  });

  test("a spelling two answers share goes to the more famous one", () => {
    const answers = buildAnswers([raw("Marie Curie", 200), raw("Pierre Curie", 120)], { surname: true });
    expect(answers[0].keys).toContain("curie");
    expect(answers[1].keys).not.toContain("curie");
  });

  test("an answer's own name is never taken by a more famous answer's alias", () => {
    const answers = buildAnswers([raw("strange quark", 60, ["s quark"]), raw("squark", 5)], {});
    expect(answers.find((a) => a.label === "squark")?.keys).toEqual(["squark"]);
    expect(answers.find((a) => a.label === "strange quark")?.keys).toEqual(["strangequark"]);
  });

  test("a letter twist keeps only answers starting with it and ranks them afresh", () => {
    const answers = buildAnswers(SORTS, {}, "b");
    expect(answers.map((a) => a.label)).toEqual(["bubble sort", "bogosort"]);
    expect(answers[0].rank).toBe(1);
  });

  test("under a letter twist, what's typed has to start with the letter too", () => {
    const answers = buildAnswers([raw("PHP", 90, ["Hypertext Preprocessor", "PHP: Hypertext Preprocessor"])], {}, "p");
    const prompt: Prompt = { key: "test", field: "cs", text: "Name a test", twist: "P", answers };
    expect(answers[0].keys).toEqual(["php", "phphypertextpreprocessor"]);
    expect(findAnswer("php", prompt)?.label).toBe("PHP");
    expect(findAnswer("Hypertext Preprocessor", prompt)).toBeNull();
    expect(findAnswer("hphypertextpreprocessor", prompt)).toBeNull();
  });

  test("only letters with enough answers can be a twist", () => {
    const rows = Array.from({ length: 15 }, (_, i) => raw(`p${i}`, 20 - i)).concat([raw("zig", 3)]);
    expect(lettersWithEnough(rows)).toEqual(["p"]);
  });

  test("a day survives packing, with or without fame", () => {
    const day = { day: "2026-12-01", number: 1, prompts: [promptOf(SORTS)] };
    expect(unpack(JSON.parse(JSON.stringify(pack(day))))).toEqual(day);
    const old = { ...day, prompts: day.prompts.map((p) => ({ ...p, answers: p.answers.map(({ links: _, ...rest }) => rest) })) };
    expect(pack(old).prompts[0]).not.toHaveProperty("fame");
    expect(unpack(JSON.parse(JSON.stringify(pack(old))))).toEqual(old);
  });
});

describe("matching what was typed", () => {
  const prompt = promptOf(SORTS, { strip: ["sort"] });
  const label = (typed: string) => findAnswer(typed, prompt)?.label ?? null;

  test("names, aliases and short forms all find the answer", () => {
    expect(label("Quicksort")).toBe("quicksort");
    expect(label("quick sort")).toBe("quicksort");
    expect(label("sinking sort")).toBe("bubble sort");
    expect(label("bubble")).toBe("bubble sort");
    expect(label("mergesort")).toBe("merge sort");
  });

  test("a small typo is forgiven in a long answer but not a short one", () => {
    expect(label("quiksort")).toBe("quicksort");
    expect(label("insertoin sort")).toBe("insertion sort");
    expect(label("bogo sorte")).toBe("bogosort");
    expect(label("bubbel")).toBeNull();
  });

  test("a long wrong answer doesn't land on a short right one", () => {
    const structures = promptOf([raw("stack", 90), raw("queue", 80), raw("hash table", 70), raw("insulin", 60)]);
    expect(findAnswer("linked list", structures)).toBeNull();
    expect(findAnswer("testosterone", structures)).toBeNull();
    expect(findAnswer("hash tabel", structures)?.label).toBe("hash table");
  });

  test("a different thing one letter away isn't a typo", () => {
    const moons = promptOf([raw("Moon", 300, ["Earth I", "Luna"]), raw("Charon", 90, ["Pluto I"]), raw("boson", 80)]);
    expect(findAnswer("Earth", moons)).toBeNull();
    expect(findAnswer("Pluto", moons)).toBeNull();
    expect(findAnswer("bison", moons)).toBeNull();
    expect(findAnswer("Earth I", moons)?.label).toBe("Moon");
  });

  test("nonsense and blanks match nothing", () => {
    expect(label("")).toBeNull();
    expect(label("   ")).toBeNull();
    expect(label("gold")).toBeNull();
  });

  test("a typo never turns one number into another", () => {
    const missions = promptOf([raw("Apollo 11", 90), raw("Apollo 12", 60), raw("Voyager 1", 80), raw("Voyager 2", 70)]);
    expect(findAnswer("Apollo 12", missions)?.label).toBe("Apollo 12");
    expect(findAnswer("Appollo 13", missions)).toBeNull();
    expect(findAnswer("Voyaegr 2", missions)?.label).toBe("Voyager 2");
  });
});

describe("did you mean", () => {
  const prompt = promptOf(
    [raw("quicksort", 58), raw("bubble sort", 56, ["sinking sort"]), raw("Kruskal's algorithm", 40), raw("heapsort", 39), raw("Zig", 30), raw("Zimbu", 2), raw("Apollo 11", 9), raw("Apollo 12", 8)],
    { strip: ["sort", "algorithm"] },
  );
  const names = (typed: string) => suggest(typed, prompt)?.label ?? null;

  test("a near miss offers the answer it's close to", () => {
    expect(names("quiksort")).toBe("quicksort");
    expect(names("kruskel")).toBe("Kruskal's algorithm");
    expect(names("bubbel sort")).toBe("bubble sort");
    expect(names("heepsort")).toBe("heapsort");
  });

  test("a name typed so far is offered over a different name it's two typos from", () => {
    const gibbons = promptOf([raw("Western hoolock gibbon", 30, ["western hoolock"]), raw("Eastern hoolock gibbon", 20)]);
    expect(findAnswer("eastern hoolock", gibbons)?.label).toBe("Western hoolock gibbon");
    expect(suggest("eastern hoolock", gibbons)?.label).toBe("Eastern hoolock gibbon");
  });

  test("only the closest answer is offered", () => {
    const planets = promptOf([raw("Mars", 90), raw("Mercury", 80), raw("Marcy", 2)]);
    expect(suggest("mercurx", planets)?.label).toBe("Mercury");
    expect(suggest("marcyy", planets)?.label).toBe("Marcy");
  });

  test("most of a name typed so far offers the rest", () => {
    expect(names("kruskals algo")).toBe("Kruskal's algorithm");
    expect(names("quicks")).toBe("quicksort");
  });

  test("a few letters offer a short name once half of it is typed, but never list what's out there", () => {
    expect(names("zi")).toBeNull();
    expect(names("zim")).toBe("Zimbu");
    expect(names("heap")).toBe("heapsort");
    expect(names("qui")).toBeNull();
    expect(names("quic")).toBeNull();
    expect(names("sort")).toBeNull();
  });

  test("five letters offer the most famous name they start, typos and all", () => {
    expect(names("quick")).toBe("quicksort");
    expect(names("bubbl")).toBe("bubble sort");
    expect(names("qiuck")).toBe("quicksort");
    expect(names("krusk")).toBe("Kruskal's algorithm");
    expect(names("apollo")).toBe("Apollo 11");
  });

  test("a misremembered name with a dropped middle initial still finds the person", () => {
    const programmers = promptOf([raw("Linus Torvalds", 120), raw("Terry A. Davis", 26), raw("Terence Tao", 90, ["Terry Tao"])], { surname: true });
    expect(suggest("terry davis", programmers)?.label).toBe("Terry A. Davis");
    expect(suggest("terry dav", programmers)?.label).toBe("Terry A. Davis");
    expect(suggest("linus torvlads", programmers)?.label).toBe("Linus Torvalds");
    expect(suggest("terry t", programmers)?.label).toBe("Terence Tao");
  });

  test("numbers have to agree, and an answer already typed exactly offers nothing", () => {
    expect(names("apollo 13")).toBeNull();
    expect(names("apollo 1")).toBeNull();
    expect(names("apollo 12")).toBeNull();
    expect(names("heapsort")).toBeNull();
  });

  test("under a letter twist only answers typed with that letter are offered", () => {
    const twisted: Prompt = { ...prompt, twist: "Q" };
    expect(suggest("quiksort", twisted)?.label).toBe("quicksort");
    expect(suggest("heepsort", twisted)).toBeNull();
  });
});

describe("days", () => {
  test("puzzle numbers count from the first day", () => {
    expect(dayNumber("2026-12-01")).toBe(1);
    expect(dayNumber("2027-01-01")).toBe(32);
    expect(dayOfNumber(32)).toBe("2027-01-01");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(localDay(new Date(2026, 11, 5, 23, 59))).toBe("2026-12-05");
  });
});

describe("choosing the day's prompts", () => {
  const entry = (key: string, field: string, people = false): CatalogEntry => ({ key, field, prompt: key, where: "", people });
  const catalog = [entry("a", "cs"), entry("b", "cs"), entry("c", "cs"), entry("d", "math"), entry("e", "bio", true), entry("f", "chem", true)];

  test("the same day always gives the same order", () => {
    const order = () => leastRecentFirst(catalog, new Map(), randomFrom(seedOf("2026-12-01"))).map((e) => e.key);
    expect(order()).toEqual(order());
    expect(leastRecentFirst(catalog, new Map(), randomFrom(seedOf("2026-12-02"))).map((e) => e.key)).not.toEqual(order());
  });

  test("prompts never used come first, then the ones used longest ago", () => {
    const lastUsed = new Map([
      ["a", 5],
      ["b", 2],
      ["c", 9],
      ["d", 1],
      ["e", 3],
    ]);
    const order = leastRecentFirst(catalog, lastUsed, randomFrom(1)).map((e) => e.key);
    expect(order).toEqual(["f", "d", "b", "e", "a", "c"]);
  });

  test("a day takes at most two prompts from a field and one about people", () => {
    expect(fits(catalog[2], [catalog[0], catalog[1]])).toBe(false);
    expect(fits(catalog[3], [catalog[0], catalog[1]])).toBe(true);
    expect(fits(catalog[5], [catalog[4]])).toBe(false);
    expect(fits(catalog[0], [catalog[0]])).toBe(false);
  });
});

describe("the share text", () => {
  test("is the number, the score and one emoji per prompt", () => {
    expect(shareText(12, [2, 4, 0, 1, null, 3, 5])).toBe(
      "Quarkillion #12 🔬\n300\n\n🧬💥🍃🦠⬛⚛️✨\n\nhttps://shlok-bhakta.github.io/quarkillion",
    );
  });
});
