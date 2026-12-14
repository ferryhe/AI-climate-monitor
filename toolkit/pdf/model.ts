import type {Kind} from "../../contracts/index.ts";
export type Candidate = {
  kind: Kind; page: number; title: string; text: string; ref: string;
  date?: string; endDate?: string; dateLabel?: string; publisherHint?: string;
};
export type Page = {page: number; lines: string[]};
export type Draft = {
  month: string; sha256: string; restricted: boolean; candidates: Candidate[];
  pageLinks: Record<number,string[]>; pages: number;
};
export const compact = (s: string) => s.replace(/\s/g,"").toUpperCase();
export const clean = (s: string) => s.replace(/\s+/g," ").trim();
const months = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
export function dates(label: string) {
  const m = /^(\d{1,2})(?:\s*[-–—]\s*(\d{1,2}))?\s+([a-z]{3,9})\s+(20\d\d)$/i.exec(label.trim());
  if (!m) return {};
  const month = months.indexOf(m[3].slice(0,3).toUpperCase())+1;
  const value = (day: string) => [m[4],String(month).padStart(2,"0"),day.padStart(2,"0")].join("-");
  const date = value(m[1]);
  const endDate = m[2] && value(m[2]);
  if (![date,endDate ?? date].every(d=>Number.isFinite(Date.parse(d)) && new Date(d).toISOString().startsWith(d))
    || (endDate && endDate < date)) return {};
  return endDate ? {date,endDate} : {date};
}
