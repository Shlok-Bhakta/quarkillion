import { sparql } from "./wikidata.ts";

const [root, least = "20", most = "3000"] = process.argv.slice(2);
if (!root) {
  console.log("Usage: npm run discover -- <QID of a broad class> [fewest members] [most members]");
  console.log("Example: npm run discover -- Q8366 20 2000   (kinds of algorithm)");
  process.exit(1);
}

const rows = await sparql(`SELECT ?c ?cl (COUNT(DISTINCT ?x) AS ?n) WHERE {
  ?c wdt:P279* wd:${root}. ?x wdt:P31 ?c; wikibase:sitelinks ?links. FILTER(?links >= 1)
  ?c rdfs:label ?cl. FILTER(lang(?cl) = "en")
} GROUP BY ?c ?cl HAVING(COUNT(DISTINCT ?x) >= ${Number(least)} && COUNT(DISTINCT ?x) <= ${Number(most)}) ORDER BY DESC(?n)`);

for (const row of rows) {
  const id = row.c!.value.split("/").pop();
  console.log(`${row.n!.value.padStart(5)}  ${id}  ${row.cl!.value}    where: "?e wdt:P31 wd:${id}."`);
}
