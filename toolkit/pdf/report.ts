import {monthKey} from "../../contracts/index.ts";
import {coverage} from "../registry/coverage.ts";
import {publicationIndex,matchPublisher} from "../registry/report.ts";
import {articles} from "../updates/records.ts";
import {calendar} from "../events/table.ts";
import {executive} from "../summary/complete.ts";
import {splitReport} from "./sections.ts";
import {content,type Layout,type Line} from "./layout.ts";
import type {Draft} from "./model.ts";

export function reconcile(items:{number?:number}[],expected:number,kind:string) {
  if(!expected || items.length!==expected || items.some((x,i)=>x.number!==i+1))
    throw Error("Check "+kind+" numbering. Expected 1 to "+expected+", found "+items.length+" rows.");
}

export function report(doc:Layout,month:string) {
  monthKey(month);
  const {edition,monthly,expectedUpdates,expectedSources,withUpdates,sections:s}=splitReport(doc);
  const rows=coverage(monthly?s.other:s.appendixA,doc,monthly);
  const {updates,sources,supplemental}=articles(s.body,doc,monthly);
  const publishers=sources.map(x=>({...x,registryRef:matchPublisher(x.name,rows,monthly),
    watch:/cross.cutting watch$/i.test(x.name)}));
  const publications=monthly?publicationIndex(s.appendixA,doc):[];
  const events=calendar(s.dates,doc,monthly);
  const summary=executive(s.summary,doc);
  const findings=summary.filter(x=>x.number);
  const notes:string[]=[];
  const sourceCount=rows.length+publishers.filter(x=>!x.registryRef && !x.watch).length;
  if(monthly) {
    const printed=s.body.filter(l=>/^(?:📎\s*)?Sources?\s*:/i.test(l.t)).length;
    if(!printed || printed!==updates.length) throw Error("Unnumbered items disagree with printed source lines");
    notes.push("The initial report has no item numbers. Local references follow the "+printed+" printed citations.");
    const overlap=publishers.filter(p=>p.registryRef).length;
    notes.push(publishers.length+" body sections and "+rows.length+" appendix entries overlap in "+overlap+
      " places. The cover counts "+withUpdates+" organizations with relevant updates.");
  } else {
    reconcile(updates,expectedUpdates,"update");
    reconcile(rows,expectedSources,"coverage");
    const unmatched=publishers.filter(p=>!p.registryRef && !p.watch);
    if(unmatched.length) notes.push("Unmatched publisher sections: "+unmatched.map(p=>p.ref).join(", "));
  }
  if(sourceCount!==expectedSources) notes.push("The cover lists "+expectedSources+
    " monitored organizations. Only "+sourceCount+" distinct names could be reconciled from body and coverage rows.");
  reconcile(findings,findings.length,"executive development");
  if(!events.length || !publishers.length || rows.some(r=>!r.name || !r.status || !r.basis) ||
    publishers.some(p=>!p.name || !p.updates.length) ||
    updates.some(x=>!x.title || !x.text || !x.labels || !x.citation))
    throw Error("Incomplete publisher, coverage, update or calendar data");

  const ids=(entries:Line[])=>entries.map(l=>l.id);
  const complete=(a:number[],b:number[],label:string)=>{
    if(a.length!==b.length || a.some((v,i)=>b[i]!==v)) throw Error("Unaccounted or repeated "+label);
  };
  const sequence=(a:number,b:number)=>a-b;
  // Keep the introductions, table headers, footers and appendices even where
  // the four structured datasets have no corresponding output field.
  const bodyIds=[...publishers,...updates,...supplemental].flatMap(x=>x.lineIds).sort(sequence);
  complete(ids(s.body.filter(l=>l.id>=bodyIds[0])),bodyIds,"body lines");
  complete(ids(s.summary),summary.flatMap(x=>x.lineIds),"summary lines");
  const sections=Object.fromEntries(Object.entries(s).map(([k,v])=>[k,ids(v)]));
  const furniture=ids(doc.lines.filter(l=>!content(l)));
  complete(ids(doc.lines),[...Object.values(sections).flat(),...furniture].sort(sequence),"document lines");
  complete(doc.annotations.map((_,i)=>i),doc.lines.flatMap(l=>l.links).sort(sequence),"link rectangles");

  const pageLinks:Draft["pageLinks"]={};
  for(const a of doc.annotations) if(a.url) {
    const list=pageLinks[a.page]??=[];
    if(!list.includes(a.url)) list.push(a.url);
  }
  const missingLinks=updates.filter(u=>!u.urls.length).map(x=>x.ref);
  if(missingLinks.length) notes.push("Printed citations without embedded URLs: "+missingLinks.join(", "));
  const uncertainEvents=events.filter(e=>!e.date).map(e=>e.ref);
  const uncertainUpdates=updates.filter(u=>!u.date).map(u=>u.ref);
  const counts={pages:doc.pages,lines:doc.lines.length,annotations:doc.annotations.length,
    externalLinks:doc.annotations.filter(a=>a.url).length,sources:sourceCount,coverageRows:rows.length,
    publisherSections:publishers.length,watchSections:publishers.filter(p=>p.watch).length,
    publications:publications.length,updates:updates.length,dates:events.length,summaryParts:summary.length,
    developments:findings.length,supplemental:supplemental.length};
  const cover={expectedSources,withUpdates,expectedUpdates:monthly?undefined:expectedUpdates};
  const common={month,edition,sha256:doc.sha256,restricted:true,pages:doc.pages};
  const validation={...common,counts,cover,notes,missingLinks,uncertainEvents,uncertainUpdates};
  const evidence={...common,sections,furniture,annotations:doc.annotations,lines:doc.lines};
  function context(lines:Line[],records:{lineIds:number[]}[]) {
    const assigned=new Set(records.flatMap(row=>row.lineIds));
    return lines.filter(l=>!assigned.has(l.id)).map(({id,p,t})=>({id,page:p,text:t}));
  }
  const sourceData={cover,coverage:rows,publishers,publications,
    coverageContext:context(monthly?s.other:s.appendixA,rows),
    publicationContext:monthly?context(s.appendixA,publications):[]};
  const calendarContext=context(s.dates,events);
  const updateContext=context(s.body,[...publishers,...updates,...supplemental]);
  const draft={...common,pageLinks,candidates:[...updates,...events,...summary],sources:sourceData,
    calendarContext,updateContext,supplemental,validation} satisfies Draft & Record<string,unknown>;
  return {common,draft,sourceData,updates,events,summary,supplemental,evidence,validation};
}
export type Report=ReturnType<typeof report>;
