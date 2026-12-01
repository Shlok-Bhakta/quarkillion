const FIRST_DAY = "2026-12-01";
const MS_PER_DAY = 86_400_000;

const pad = (n: number) => String(n).padStart(2, "0");
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);

export const localDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const utcDay = (date: Date) => date.toISOString().slice(0, 10);
export const addDays = (day: string, days: number) => new Date(utc(day) + days * MS_PER_DAY).toISOString().slice(0, 10);
export const dayNumber = (day: string) => Math.round((utc(day) - utc(FIRST_DAY)) / MS_PER_DAY) + 1;
export const dayOfNumber = (number: number) => addDays(FIRST_DAY, number - 1);
