# Quarkillion

A daily STEM guessing game. Seven prompts ("Name a sorting algorithm"), one answer each. You start at the tree of knowledge, and every right answer zooms you in: the less famous it is, the further you go, through a leaf, its cells, one cell, DNA, an atom and its nucleus, down to a quark.

Play: https://shlok-bhakta.github.io/quarkillion/

## How it works

Nobody's answers are collected, so "rare" can't mean "rare among players". Instead it comes from Wikidata:

- **A prompt is a Wikidata category.** `catalog/catalog.json` lists them: a prompt, and the SPARQL pattern that selects its members (every sorting algorithm, every moon of Jupiter, every Turing Award winner).
- **Its members are the answers.** Their names and aliases are what a typed answer is checked against, so "Au" is gold and "bubblesort" is bubble sort. A small typo in a long answer is forgiven. As you type, one chip offers the closest answer: from three letters once they're half of a name, from five letters for any name they start (typos included, so "terry dav" offers Terry A. Davis), most famous first. Enter or Dive takes the chip.
- **Fame is the sitelink count**: how many pages the answer has across Wikipedia's language editions and its sister sites (Wikiquote, Commons and the rest).
- **Rarity stands in for the crowd.** We assume people think of an answer in proportion to its fame cubed (recall is much more lopsided than Wikipedia coverage), and an answer's rarity is the share of those imagined guesses that land on your answer or on one less famous than it (answers exactly as famous as yours don't add to it, so a long flat tail can still reach the bottom depth). "Top 3% obscure" means only about 3 in 100 guesses go that deep. The depth is read straight off it:

| Depth | Verdict | Rarity | Points |
| --- | --- | --- | --- |
| 🍃 Leaf | Surface level | over 50% | 10 |
| 🦠 Cell | Common knowledge | 25–50% | 20 |
| 🧬 DNA | Solid pick | 12–25% | 35 |
| ⚛️ Atom | Nice pull | 5–12% | 55 |
| 💥 Nucleus | Deep cut | 1.5–5% | 80 |
| ✨ Quark | Galaxy brain | 1.5% or less | 100 |
| 🌌 Planck | One in a quarkillion | the rarest answer on the list | 150 |
| ⬛ | Out of focus | not on the list | 0 |

🌌 goes to the answer with the fewest sitelinks on the whole list, and to every answer tied with it. It's worked out when you answer, so it applies to every puzzle, old ones included.

## The zoom

Your points add up to how deep you are: every 100 points is one stop down, tree (0), leaf (100), leaf cells (200), cell (300), DNA (400), atom (500), nucleus (600) and quark (700). Seven galaxy-brain answers land exactly on the quark; 🌌 answers can carry you past it to the Planck length (800), where space itself foams. Between stops you're partway, and the readout shows the real width of what you're looking at.

Each prompt has a 30-second clock, and you can guess as often as you like: a wrong guess only costs time. When the clock runs out, whatever is typed is tried once more, and the prompt is lost if it's wrong. On some days one prompt adds a twist: the answer has to start with a given letter.

Puzzle #1 (2026-12-01) was scored by rank before rarity existed, so its verdicts and percents don't always agree.

## The look

`src/stage/` draws one continuous world in three.js. Each scene is nested inside the last at the exact spot the camera zooms into, at its true size and angle: the tree holds the leaf, the leaf's surface is the honeycomb of cells, the middle cell is the plant cell with its nucleus, the nucleus holds a strand of DNA, one atom on it, its nucleus, one proton's three quarks, and under them the Planck foam. The next scene is already faintly there inside the current one, and the scenes cross-fade as you pass through, so it reads as one zoom.

Everything is glowing lines, then one screen pass that paints (lines smeared along a drifting flow field into brush strokes with bristles, redrawn eight times a second like hand-drawn animation, on paper grain), adds bloom, and plays CRT (a curved screen with rounded corners, colour fringing, a rolling bar, grain, and static when an answer misses). Scanlines are a CSS overlay at full resolution, and a bezel over the page rounds the whole screen. Without WebGL the page falls back to flat SVG drawings, and with reduced motion it doesn't animate.

It's built for phones: the scene renders at 80% of CSS pixels (never device pixels) into one target, the bloom at a quarter of that, all noise comes from one small texture, and it draws at most 30 frames a second. If a phone still can't keep 24, it steps the resolution down (66%, 55%, 45%) until it can. In development `?quality=0.5` pins it.

On phones the answer box sits at the bottom, in thumb reach. The screen (scene, bezel and all) is pinned to the part above the keyboard, so it follows the keyboard up instead of sliding under it, and while you type the scene grows behind the prompt. The chip and Skip sit right above the box and Next takes its place. The page can't be pinch-zoomed or dragged out of place; only the result page scrolls.

## A day's puzzle

A GitHub Action (`.github/workflows/deploy.yml`) runs every night. For each day through the day after tomorrow that has no puzzle yet, `scripts/generate.ts`:

1. orders the catalog by how long ago each prompt was last used, with a shuffle seeded by the date to break ties;
2. takes seven, at most two per field and one about people;
3. fetches each one's answers from Wikidata and writes `public/days/YYYY-MM-DD.json`.

The file is committed and never rewritten, so everyone is scored against the same answers even if Wikipedia changes during the day. Then the site is built and published to GitHub Pages. The game itself is static: your progress and streak live in your browser, and nothing is sent anywhere.

## The result

Finishing copies this, which the crew's Dailies page reads:

```
Quarkillion #12 🔬
350

🧬💥🍃🦠⬛⚛️🌌

https://shlok-bhakta.github.io/quarkillion
```

## Adding prompts

```sh
npm run discover -- Q8366 20 2000    # kinds of algorithm with 20 to 2000 members
npm run check-catalog -- my-new-key  # fetch one prompt and print a sample of each depth
npm run check-catalog                # the whole catalog
```

`discover` lists the subclasses of a broad Wikidata class with how many members each has. Pick the ones that make a good question, add them to `catalog/catalog.json`, and read what `check-catalog` prints before committing: Wikidata's categories are loose, and a pattern that looks right can pull in nonsense. An entry:

```json
{
  "key": "sorting-algorithm",
  "field": "cs",
  "prompt": "Name a sorting algorithm",
  "where": "?e wdt:P31/wdt:P279* wd:Q181593.",
  "strip": ["sort", "sorting", "algorithm"]
}
```

- `where`: a SPARQL pattern binding `?e` to each answer.
- `min`: the fewest sitelinks an answer needs (default 1). Keep it low: an answer someone knows but the list doesn't is the worst miss, while an extra obscure answer costs nothing. People prompts use 10 with a `limit` of 1500.
- `limit`: the most answers kept, most famous first (default 1000).
- `strip`: words a player can leave out ("bubble" for "bubble sort").
- `surname` and `people`: for prompts about people. A surname alone is accepted, and a day has at most one of them.
- `letters`: `true` lets this prompt get the starts-with twist. Only for big, familiar categories: a letter needs 15 answers to be used.
- `titles`: `true` shows the English Wikipedia title instead of the Wikidata label. For species, whose labels are often Latin.
- `expect`: answers everyone would give. `check-catalog` fails if one isn't accepted, and the nightly job skips the prompt that day.

## Developing

Node 22.18 or newer.

```sh
npm install
npm run generate   # writes the missing puzzles into public/days
npm run dev
npm test
```

`shared/` holds the game's logic (matching, depths, the share text), used by both the page and the scripts. `src/` is the page. `scripts/` talks to Wikidata.
