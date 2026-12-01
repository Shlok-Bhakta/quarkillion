export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/^\s*the\s+/, "")
    .replace(/[^a-z0-9+#]+/g, "");
}

export const withoutParenthetical = (text: string) => text.replace(/\s*\([^)]*\)\s*$/, "").trim();

function withoutWords(text: string, words: string[]): string {
  const bare = (word: string) => word.toLowerCase().replace(/[^a-z0-9]/g, "");
  const drop = new Set(words.map(bare));
  return text
    .split(/\s+/)
    .filter((word) => !drop.has(bare(word)))
    .join(" ");
}

const MAX_ALIAS = 60;

export function keysFor(forms: string[], options: { strip?: string[]; surname?: boolean } = {}): string[] {
  const keys = new Set<string>();
  const add = (text: string) => {
    const key = normalize(text);
    if (key) keys.add(key);
  };
  for (const form of forms) {
    if (form.length > MAX_ALIAS) continue;
    add(form);
    const bare = withoutParenthetical(form);
    add(bare);
    if (options.strip?.length) add(withoutWords(bare, options.strip));
  }
  if (options.surname && forms[0]) {
    const words = withoutParenthetical(forms[0]).split(/\s+/);
    const last = words[words.length - 1];
    if (words.length > 1 && last.length >= 4) add(last);
  }
  return [...keys];
}
