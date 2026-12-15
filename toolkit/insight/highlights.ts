import {existsSync} from "node:fs";
import {join} from "node:path";
import {loadBatch,type Dashboard} from "../dashboard/data.ts";
import {digest,format,read,save} from "../workspace.ts";

export type Highlight={ref:string;reason:string};
export type Briefing={issue:string;introduction:string;dates:Highlight[];updates:Highlight[]};
// A reproducible reading list for the local editor. Compare the words in
// each title to the lead findings, then prefer actionable calendar entries.
export function shortlist({issue,label,month,items}:Dashboard["issues"][number]) {
  const tokens=(text:string)=>new Set(text.toLowerCase().match(/[a-z]{4,}/g)??[]);
  const lead=items.filter(i=>i.ref==="overview"||i.number&&i.number<=3).map(i=>tokens(i.title+" "+i.text));
  const rank=(item:typeof items[number])=>{
    const words=tokens(item.title);
    const overlap=Math.max(0,...lead.map(s=>[...words].filter(w=>s.has(w)).length));
    return overlap/Math.sqrt(words.size||1)+(/^(DEADLINE|REVIEW)$/.test(item.category)?1:0);
  };
  const select=(kind:"events"|"updates")=>items.filter(i=>i.kind===kind&&(kind==="updates"||
    i.date&&(i.endDate??i.date).slice(0,7)>=month&&!/SUPERSEDED|EXPIRED/i.test(i.dateLabel)))
    .map(i=>({i,score:rank(i)})).sort((a,b)=>b.score-a.score||
      (a.i.date??"").localeCompare(b.i.date??"")).slice(0,6)
    .map(({i})=>({ref:i.ref,title:i.title,source:i.source,date:i.dateLabel,page:i.page,urls:i.urls}));
  return {issue,label,month,dates:select("events"),updates:select("updates")};
}
export function candidates(folder:string) {
  const batch=loadBatch(folder);
  const list=batch.data.issues.map(shortlist);
  const output=join(batch.folder,"candidates-"+digest(format(list)).slice(0,16)+".json");
  if(!existsSync(output))save(output,list);
  return {output,editions:list.length};
}
const short=(s:unknown,max:number)=>typeof s==="string"&&!!s.trim()&&s.length<=max&&!/[\r\n]/.test(s);

// Resolve every selection against its own report, including automatic extracts.
export function checkHighlights(issues:Dashboard["issues"],value:unknown):Briefing[] {
  if(!Array.isArray(value)||value.length!==issues.length)throw Error("Expected one briefing per PDF");
  return issues.map(report=>{
    const {issue,label,items}=report;
    let brief=value.find(b=>b?.issue===issue);
    if(brief?.auto===true){
      const list=shortlist(report);
      const excerpt=(ref:string,max:number)=>{
        const text=items.find(x=>x.ref===ref)?.text.replace(/\s+/g," ").trim()??"";
        return text.length<=max?text:text.slice(0,max-1).replace(/\s+\S*$/,"")+"…";
      };
      const picks=(rows:{ref:string}[])=>rows.slice(0,3).map(({ref})=>({ref,reason:excerpt(ref,180)}));
      brief={introduction:excerpt("overview",240),dates:picks(list.dates),updates:picks(list.updates)};
    }
    if(!short(brief?.introduction,240))throw Error("Missing or long introduction for "+label);
    const seen=new Set<string>();
    function check(list:Highlight[],kind:"events"|"updates"){
      if(!Array.isArray(list)||!list.length||list.length>3)throw Error("Select 1-3 "+kind+" for "+label);
      return list.map(pick=>{
        const entry=items.find(i=>i.kind===kind&&i.ref===pick?.ref);
        if(!entry||seen.has(entry.ref)||!short(pick.reason,180))throw Error("Check "+kind+" selection in "+label);
        seen.add(entry.ref);
        return {ref:entry.ref,reason:pick.reason};
      });
    }
    return {issue,introduction:brief.introduction,dates:check(brief.dates,"events"),updates:check(brief.updates,"updates")};
  });
}
function prepare(folder:string,data:Dashboard) {
  const choices=checkHighlights(data.issues,read(join(folder,"highlight-picks.json")));
  const output=join(folder,"highlights-"+digest(format(choices)).slice(0,16)+".json");
  return {choices,output};
}
export function highlights(folder:string) {
  const batch=loadBatch(folder);
  const {choices,output}=prepare(batch.folder,batch.data);
  if(!existsSync(output))save(output,choices);
  if(format(read(output))!==format(choices))throw Error("Highlight file changed");
  return {output,editions:choices.length,dates:choices.flatMap(b=>b.dates).length,updates:choices.flatMap(b=>b.updates).length};
}
export function readHighlights(folder:string,data:Dashboard) {
  if(!existsSync(join(folder,"highlight-picks.json")))return [];
  const {choices,output}=prepare(folder,data);
  if(!existsSync(output)||format(read(output))!==format(choices))throw Error("Run highlights for this batch before dashboard");
  return choices;
}
