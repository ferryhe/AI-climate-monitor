import {compact,columns,span,urls,type Line,type Layout} from "../pdf/layout.ts";
import {dates} from "../pdf/model.ts";
import {intervals} from "../pdf/sections.ts";

const labels=["PUBLICATION","DEADLINE","CONFERENCE","WEBINAR","REVIEW","LAUNCH","SUMMIT","EVENT","WATCH"];
export function dateFields(raw:string) {
  const label=labels.find(t=>compact(raw).endsWith(t));
  const dateLabel=label ? raw.replace(new RegExp(label.split("").join("\\s*")+"$","i"),"").trim() : raw;
  // Preserve the complete label, including registration cutoffs and approximate dates.
  const exact=/^(\d{1,2}(?:\s*[-–—]\s*\d{1,2})?\s+[A-Za-z]{3,9}\s+20\d\d)\b/.exec(dateLabel);
  const cross=/^(\d{1,2}\s+[a-z]{3,9})\s*[–-]\s*(\d{1,2}\s+[a-z]{3,9})\s+(20\d\d)\b/i.exec(dateLabel);
  const value=/INFERRED|SUPERSEDED|DERIVED DATE|EXPIRED/i.test(dateLabel) ? {} :
    cross ? {date:dates(cross[1]+" "+cross[3]).date,endDate:dates(cross[2]+" "+cross[3]).date}
    : exact ? dates(exact[1]) : {};
  return {dateLabel,category:label,...value};
}
export function calendar(lines:Line[],doc:Layout,monthly:boolean) {
  const index=lines.findIndex(l=>["DATE(S)","DATE"].includes(compact(l.t)));
  if(index<0) throw Error("Calendar column header missing");
  const header=lines.slice(index,index+(monthly?5:4));
  if(compact(header[1].t)!=="EVENT" || compact(header[3].t)!=="RELEVANCE")
    throw Error("Unknown calendar columns");
  const fields=header.map(l=>l.x);
  const rows:Line[]=[];
  // Some layouts repeat the header, others flow across twenty pages without it.
  for(let i=index;i<lines.length;i++) {
    if(["DATE(S)","DATE"].includes(compact(lines[i].t)) && compact(lines[i+1]?.t || "")==="EVENT") {
      i+=header.length-1;
    } else rows.push(lines[i]);
  }
  const starts:number[]=[];
  let last:Line|undefined;
  for(const [i,l] of rows.entries()) {
    if(l.x>fields[0]+10 || l.h<(monthly?9:7.7)) continue;
    if(!last || last.p!==l.p || l.y-last.y>=21) {
      let start=i;
      while(start>0 && rows[start-1].p===l.p && l.y-rows[start-1].y<7) start--;
      starts.push(start);
    }
    last=l;
  }
  if(!starts.length || starts[0]!==0) throw Error("Calendar has unassigned rows");
  return intervals(rows,starts).map((group,i)=>{
    const [left,title,publisherHint,text,linkText]=columns(group,fields);
    // Independently check the row breaks against the small type used for category badges.
    const badge=group.flatMap(l=>l.words.filter(w=>w.x<fields[1]-1.2 && w.h<(monthly?9:7.65))).map(w=>w.t).join("");
    const date=dateFields(left);
    if(!date.category || compact(badge)!==date.category || !date.dateLabel || !title || !publisherHint || !text)
      throw Error("Incomplete calendar row or category mismatch on page "+group[0].p+" at row "+(i+1));
    return {kind:"events" as const,ref:"e"+(i+1),...date,title,publisherHint,text,linkText,
      urls:urls(group,doc),...span(group)};
  });
}
