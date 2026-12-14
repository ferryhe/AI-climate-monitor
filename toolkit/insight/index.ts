import type {Edition} from "../../contracts/index.ts";

// Build the evidence list for a local AI editor. Keep the editor's judgment explicit.
export function brief(edition: Edition) {
  const candidates=edition.items.filter(i=>i.kind!=="events" || (i.endDate ?? i.date).slice(0,7)>=edition.month);
  const dates=candidates.filter(i=>i.kind==="events").sort((a,b)=>a.date.localeCompare(b.date));
  const reports=candidates.filter(i=>i.kind!=="events");
  return {month:edition.month,dates,reports};
}
