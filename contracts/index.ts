export const kinds = ["updates", "summary", "events"] as const;
export type Kind = (typeof kinds)[number];
export type Source = { id: string; name: string; country: string; url: string };
export type Item = {
  id: string; kind: Kind; sourceId: string; title: string; text: string;
  date: string; url: string; page?: number; endDate?: string; category?: string; section?: string;
};
export type Pick = { target: string; reason: string };
export type Edition = {
  month: string; reportUrl?: string; items: Item[]; insight: Pick[]; sample?: boolean; introduction?:string;
};
export type Catalog = { version: 1; months: string[]; sources: Source[] };

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
function object(value: unknown, keys: string): asserts value is Record<string, unknown> {
  check(value && typeof value === "object" && !Array.isArray(value), "Expected an object");
  const allowed = keys.split(" ");
  for (const key of Object.keys(value)) check(allowed.includes(key), "Unexpected field: " + key);
}
function field(value: unknown, max = 3000): asserts value is string {
  check(typeof value === "string" && value.trim() && value.length <= max, "Missing or invalid text");
}
export function id(value: unknown): asserts value is string {
  field(value, 90);
  check(/^[a-z0-9][a-z0-9_-]*$/.test(value), "Invalid ID: " + value);
}
export function monthKey(value: unknown): asserts value is string {
  check(typeof value === "string" && /^20\d\d-(0[1-9]|1[012])$/.test(value), "Expected YYYY-MM");
}
function date(value: unknown): asserts value is string {
  field(value, 10);
  check(/^20\d\d-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value, "Invalid date: " + value);
}
function url(value: unknown): asserts value is string {
  field(value, 2048);
  const u = new URL(value);
  check(u.protocol === "https:" && !u.username && !u.password, "Use a public HTTPS link");
}
export function validateSources(value: unknown): asserts value is Source[] {
  check(Array.isArray(value), "Expected a list of sources");
  const ids = new Set<string>();
  for (const s of value) {
    object(s, "id name country url");
    id(s.id); field(s.name, 150); url(s.url); field(s.country, 2);
    check(/^[A-Z]{2}$/.test(s.country), "Use a country code or ZZ for global");
    check(!ids.has(s.id), "Duplicate source: " + s.id);
    ids.add(s.id);
  }
}
export function validateCatalog(data: unknown): asserts data is Catalog {
  object(data, "version months sources");
  check(data.version === 1 && Array.isArray(data.months) && data.months.length, "No editions");
  data.months.forEach(monthKey);
  check(new Set(data.months).size === data.months.length, "Duplicate month");
  validateSources(data.sources);
}
export function validateEdition(data: unknown, sources: Source[]): asserts data is Edition {
  object(data, "month reportUrl sample items insight introduction");
  if(data.introduction!==undefined)check(typeof data.introduction==="string" &&
    !!data.introduction.trim() && data.introduction.length<=320,"Invalid insight introduction");
  monthKey(data.month);
  check(data.sample === undefined || typeof data.sample === "boolean", "Invalid sample flag");
  if (data.reportUrl !== undefined && data.reportUrl !== "reports/" + data.month + ".pdf") url(data.reportUrl);
  check(Array.isArray(data.items) && data.items.length, "Empty edition");
  const ids = new Map<string, unknown>();
  for (const row of data.items) {
    object(row, "id kind sourceId title text date endDate url page category section");
    if(row.category!==undefined) check(row.kind==="events" && typeof row.category==="string" &&
      /^[A-Z][A-Z _-]{0,39}$/.test(row.category),"Invalid calendar type");
    if(row.section!==undefined) check(row.kind==="summary" && typeof row.section==="string" &&
      !!row.section.trim() && row.section.length<=100,"Invalid summary section");
    id(row.id); id(row.sourceId); field(row.title, 340); field(row.text); date(row.date); url(row.url);
    check(kinds.some(k => row.kind === k), "Invalid section");
    check(sources.some(s => s.id === row.sourceId), "Unregistered source: " + row.sourceId);
    check(!ids.has(row.id), "Duplicate item: " + row.id);
    if (row.endDate !== undefined) {
      date(row.endDate);
      check(row.kind === "events" && row.endDate >= row.date, "Invalid event range");
    }
    if (row.page !== undefined) check(Number.isSafeInteger(row.page) && Number(row.page) > 0, "Invalid page");
    ids.set(row.id, row.kind);
  }
  check(Array.isArray(data.insight), "Expected insight list");
  const seen = new Set<string>();
  for (const pick of data.insight) {
    object(pick, "target reason");
    id(pick.target); field(pick.reason, 600);
    check(ids.has(pick.target) && !seen.has(pick.target), "Missing or repeated insight target");
    seen.add(pick.target);
  }
}
