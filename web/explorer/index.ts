import type { Edition, Source } from "../../contracts/index.ts";
import {country, type Row} from "../shared/index.ts";
export const titles = {updates: "Updates", summary: "Executive Summary", events: "Events", insight: "AI Insight", sources: "Sources"};
export type View = keyof typeof titles;

export function rowsFor(view: View, edition: Edition, sources: Source[]): Row[] {
  if (view === "sources") return sources.map(source => ({source})).sort((a,b) => a.source.name.localeCompare(b.source.name));
  const byId = new Map(sources.map(s => [s.id, s]));
  const rows = edition.items.map(item => ({item, source: byId.get(item.sourceId)!}));
  if (view === "insight") {
    const targets = new Map(rows.map(r => [r.item.id, r]));
    return edition.insight.map(p => ({...targets.get(p.target)!, reason:p.reason}));
  }
  return rows.filter(r => r.item.kind === view).sort((a,b) =>
    (view === "events" ? 1 : -1) * a.item.date.localeCompare(b.item.date));
}
export function matches(rows: Row[], query: string, source: string, region: string) {
  const q = query.toLowerCase().trim();
  return rows.filter(r => (!source || r.source.id === source) && (!region || region === r.source.country)
    && (!q || [r.source.id, r.source.name, country(r.source.country), r.item?.title, r.item?.text, r.reason]
      .join(" ").toLowerCase().includes(q)));
}
export function counts(rows: Row[], key: "id" | "country") {
  const map = new Map<string, number>();
  for (const {source} of rows) map.set(source[key], (map.get(source[key]) ?? 0) + 1);
  return new Map([...map].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}
