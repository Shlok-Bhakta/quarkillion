import { mkdir, readFile, writeFile } from "node:fs/promises";
import type { CatalogEntry, RawAnswer } from "../shared/types.ts";

const ENDPOINT = "https://query.wikidata.org/sparql";
const USER_AGENT = "quarkillion-build/1.0";
const DEFAULT_LIMIT = 1000;
const ALIAS_SEPARATOR = " ;; ";
const NAMES_PER_QUERY = 400;
const PAUSE_MS = 600;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Binding = Record<string, { value: string } | undefined>;

export async function sparql(query: string, attempts = 5): Promise<Binding[]> {
  for (let attempt = 1; ; attempt++) {
    let wait = attempt * 5000;
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT },
        body: `query=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(90_000),
      });
      if (response.status === 429) wait = (Number(response.headers.get("retry-after")) + 1) * 1000 || wait;
      if (!response.ok) throw new Error(`Wikidata answered ${response.status}`);
      const body = (await response.json()) as { results: { bindings: Binding[] } };
      return body.results.bindings;
    } catch (error) {
      if (attempt >= attempts) throw error;
      await sleep(wait);
    }
  }
}

const idOf = (binding: Binding) => binding.e!.value.split("/").pop()!;

export const membersQuery = (entry: CatalogEntry) =>
  `SELECT DISTINCT ?e ?links WHERE { ${entry.where} ?e wikibase:sitelinks ?links. FILTER(?links >= ${entry.min ?? 1}) } ORDER BY DESC(?links) LIMIT ${entry.limit ?? DEFAULT_LIMIT}`;

const NAME_LANGUAGES = `"en", "mul"`;

const namesQuery = (ids: string[]) => `SELECT ?e (SAMPLE(?english) AS ?en) (SAMPLE(?shared) AS ?mul) ?title (GROUP_CONCAT(DISTINCT ?a; separator="${ALIAS_SEPARATOR}") AS ?aliases) WHERE {
  VALUES ?e { ${ids.map((id) => `wd:${id}`).join(" ")} }
  OPTIONAL { ?e rdfs:label ?english. FILTER(lang(?english) = "en") }
  OPTIONAL { ?e rdfs:label ?shared. FILTER(lang(?shared) = "mul") }
  OPTIONAL {
    { ?e skos:altLabel ?a. FILTER(lang(?a) IN (${NAME_LANGUAGES})) }
    UNION { ?e wdt:P1813 ?a. FILTER(lang(?a) IN (${NAME_LANGUAGES})) }
    UNION { ?e wdt:P246 ?a. }
  }
  OPTIONAL { ?article schema:about ?e; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title. }
} GROUP BY ?e ?title`;

export async function fetchAnswers(entry: CatalogEntry): Promise<RawAnswer[]> {
  const links = new Map<string, number>();
  for (const row of await sparql(membersQuery(entry))) {
    const id = idOf(row);
    links.set(id, Math.max(links.get(id) ?? 0, Number(row.links!.value)));
  }
  const ids = [...links.keys()];
  const answers: RawAnswer[] = [];
  for (let from = 0; from < ids.length; from += NAMES_PER_QUERY) {
    await sleep(PAUSE_MS);
    for (const row of await sparql(namesQuery(ids.slice(from, from + NAMES_PER_QUERY)))) {
      const label = row.en?.value ?? row.mul?.value;
      if (!label) continue;
      answers.push({
        id: idOf(row),
        label,
        links: links.get(idOf(row))!,
        title: row.title?.value ?? null,
        aliases: row.aliases?.value ? row.aliases.value.split(ALIAS_SEPARATOR) : [],
      });
    }
  }
  return answers;
}

export async function cachedAnswers(entry: CatalogEntry, directory: string): Promise<RawAnswer[]> {
  const file = `${directory}/${entry.key}.json`;
  try {
    const saved = JSON.parse(await readFile(file, "utf8")) as { where: string; min?: number; limit?: number; rows: RawAnswer[] };
    if (saved.where === entry.where && saved.min === entry.min && saved.limit === entry.limit) return saved.rows;
  } catch {
    await mkdir(directory, { recursive: true });
  }
  const rows = await fetchAnswers(entry);
  await writeFile(file, JSON.stringify({ where: entry.where, min: entry.min, limit: entry.limit, rows }));
  return rows;
}

export async function readCatalog(): Promise<CatalogEntry[]> {
  return JSON.parse(await readFile(new URL("../catalog/catalog.json", import.meta.url), "utf8")) as CatalogEntry[];
}
