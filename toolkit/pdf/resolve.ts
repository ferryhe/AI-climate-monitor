import {validateEdition, type Source, type Pick} from "../../contracts/index.ts";
import type {Draft} from "./model.ts";

export type Decision = {
  reportUrl?:string;
  selected: {ref:string; sourceId:string; url:string; date?:string; endDate?:string; title?:string; text?:string}[];
  insight: Pick[];
};
// Explicitly select evidence and map it to a verified URL. Never infer dates from the report month.
export function resolveDraft(draft:Draft, review:Decision, sources:Source[]) {
  if (draft.restricted!==false) throw Error("Restricted or unclassified intake must stay local");
  const items=review.selected.map(d=>{
    const matches=draft.candidates.filter(c=>c.ref===d.ref);
    if (matches.length!==1) throw Error("Ambiguous or missing candidate "+d.ref);
    const c=matches[0];
    return {id:c.ref,kind:c.kind,title:d.title ?? c.title,text:d.text ?? c.text,page:c.page,
      sourceId:d.sourceId,url:d.url,date:d.date ?? c.date,endDate:d.endDate ?? c.endDate};
  });
  const edition:unknown={month:draft.month,reportUrl:review.reportUrl,items,insight:review.insight};
  validateEdition(edition,sources);
  return edition;
}
