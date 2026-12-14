export type Occurrence={
  issue:string; ref:string; title:string; category:string; source:string;
  dateLabel:string; date?:string; endDate?:string;
};
export type Decision={reason:string;refs:string[]};
export const occurrenceId=(row:Occurrence)=>row.issue+"/"+row.ref;
const normalize=(s:string)=>s.normalize("NFKC").toLowerCase().trim().replace(/[–—]/g,"-").replace(/\s+/g," ");

// Process oldest first. The latest occurrence supplies display fields, and
// every older description and qualifier remains available in the history.
export function deduplicate<T extends Occurrence>(rows:T[],decisions:Decision[]=[]) {
  const byId=new Map(rows.map(r=>[occurrenceId(r),r]));
  if(byId.size!==rows.length) throw Error("Repeated issue or calendar reference");
  const selected=new Map<string,Decision>();
  for(const d of decisions) {
    const issues=new Set<string>();
    if(!d.reason || d.refs.length<2) throw Error("Missing calendar review rationale or references");
    for(const id of d.refs) {
      const row=byId.get(id);
      if(!row || selected.has(id) || issues.has(row.issue)) throw Error("Unknown, conflicting or same-issue calendar decision: "+id);
      selected.set(id,d);
      issues.add(row.issue);
    }
  }
  const buckets=new Map<string,{reason:string;versions:T[]}>();
  const keys=new Map<string,string>();
  const fingerprint=(row:T)=>JSON.stringify([normalize(row.title),row.category,normalize(row.source),
    normalize(row.dateLabel),row.date,row.endDate]);
  for(const [id,d] of selected) {
    const key=fingerprint(byId.get(id)!);
    const prev=keys.get(key);
    keys.set(key,prev===undefined || prev===d.refs[0]?d.refs[0]:"");
  }
  for(const row of rows) {
    const id=occurrenceId(row),d=selected.get(id),sig=fingerprint(row);
    const key=d?.refs[0] ?? (keys.get(sig)||sig);
    const group=buckets.get(key)??{reason:d?.reason??"Same source, title, category and date",versions:[] as T[]};
    if(group.versions.some(r=>r.issue===row.issue)) throw Error("Ambiguous duplicate inside one report: "+id);
    if(d)group.reason=d.reason;
    group.versions.push(row);
    buckets.set(key,group);
  }
  return [...buckets.values()].map(({versions,reason})=>({
    id:occurrenceId(versions[0]),reason:versions.length>1?reason:"",versions,
    latest:versions[versions.length-1]
  }));
}
