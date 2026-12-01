export type Answer = {
  label: string;
  tier: number;
  rank: number;
  wiki: string | null;
  keys: string[];
  links?: number;
};

export type Prompt = {
  key: string;
  field: string;
  text: string;
  twist: string | null;
  answers: Answer[];
};

export type Day = {
  day: string;
  number: number;
  prompts: Prompt[];
};

export type PackedAnswer = [label: string, tier: number, rank: number, wiki: string, ...keys: string[]];

export type PackedDay = {
  day: string;
  number: number;
  prompts: { key: string; field: string; text: string; twist: string | null; answers: PackedAnswer[]; fame?: number[] }[];
};

export type CatalogEntry = {
  key: string;
  field: string;
  prompt: string;
  where: string;
  min?: number;
  limit?: number;
  strip?: string[];
  surname?: boolean;
  people?: boolean;
  letters?: boolean;
  titles?: boolean;
  expect?: string[];
};

export type RawAnswer = {
  id: string;
  label: string;
  links: number;
  title: string | null;
  aliases: string[];
};
