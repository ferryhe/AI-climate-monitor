import {columns,span,urls,type Line,type Layout} from "../pdf/layout.ts";
import {intervals} from "../pdf/sections.ts";
import type {coverage} from "./coverage.ts";

// Keep the inaugural issue's publication index as a separate cross-reference.
// Its rows can start on one page and finish below the next repeated header.
export function publicationIndex(lines:Line[],doc:Layout) {
  const rows:Line[]=[];
  let fields:number[]=[];
  for(let i=0;i<lines.length;i++) {
    const l=lines[i];
    if(l.t==="Source" && lines[i+1]?.t==="Organization" && lines[i+4]?.t==="Link") {
      fields=lines.slice(i+1,i+5).map(x=>x.x);
      i+=4;
      continue;
    }
    if(fields.length) rows.push(l);
  }
  const starts=rows.flatMap((l,i)=>l.x<=fields[0]+1 &&
    !(i>0 && rows[i-1].p===l.p && l.y-rows[i-1].y<23) ? [i]:[]);
  if(!starts.length || starts[0]!==0) throw Error("Missing publication index");
  return intervals(rows,starts).map((part,i)=>{
    const [organization,title,dateLabel,linkText]=columns(part,fields);
    if(!organization || !title || !dateLabel || !linkText) throw Error("Check publication index row "+(i+1));
    return {organization,title,dateLabel,linkText,urls:urls(part,doc),...span(part)};
  });
}

const key=(s:string)=>s.toLowerCase().replace(/^united nations /,"un ").replace(/[^a-z0-9]/g,"");
const acronym=(s:string)=>s.match(/(?:\(|— )([A-Za-z][A-Za-z0-9]{1,10})\)?$/)?.[1];
export function matchPublisher(name:string,rows:ReturnType<typeof coverage>,monthly:boolean) {
  if(/cross.cutting watch$/i.test(name)) return;
  const matches=rows.filter(r=>key(r.name)===key(name) ||
    (monthly ? key(r.name+" "+r.abbreviation)===key(name) :
      acronym(name) && acronym(name)===acronym(r.name)));
  if(matches.length===1) return matches[0].ref;
}
