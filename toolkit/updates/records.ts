import {compact,span,urls,join,type Layout,type Line} from "../pdf/layout.ts";
import {dates} from "../pdf/model.ts";
import {intervals} from "../pdf/sections.ts";

function sourceTitle(l:Line,monthly:boolean) {
  if(l.h>=13 && l.x<74 && /cross.cutting watch$/i.test(l.t)) return true;
  return l.x<74 && (monthly ? l.h>16.5 && l.h<17.5 : l.h>=13 && l.h<16);
}
// Only join a wrapped address when it continues in the middle of a path.
// Keep these as printed evidence, never as verified link annotations.
export function printedAddresses(citation:string) {
  return citation.replace(/(\S+\.[a-z]{2,}\/\S+)\r?\n(?=[a-z0-9-]+\/)/gi,"$1")
    .match(/\b(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}\/[^\s·]*/gi) ?? [];
}
export function articles(body:Line[],doc:Layout,monthly:boolean) {
  const heads:number[]=[];
  for(const [i,line] of body.entries()) {
    if(!sourceTitle(line,monthly)) continue;
    const prev=body[heads.at(-1) ?? -1];
    if(!prev || line.p!==prev.p || line.y-prev.y>35) heads.push(i);
  }
  const updates=[];
  const sources=[];
  const supplemental=[];
  for(const [n,group] of intervals(body,heads).entries()) {
    const headerEnd=group.findLastIndex(l=>sourceTitle(l,monthly))+1;
    const section="publisher-"+(n+1);
    const heading=group.slice(0,headerEnd);
    const name=join([...heading.filter(l=>sourceTitle(l,monthly)),...heading.filter(l=>!sourceTitle(l,monthly))]);
    const starts:number[]=[];
    const numbers:number[]=[];
    const extras:number[]=[];
    for(const [i,l] of group.entries()) {
      if(monthly) {
        if(Math.abs(l.x-83.6)<1 && Math.abs(l.h-12.8)<.15 &&
          !(i && Math.abs(group[i-1].h-12.8)<.15)) {
          starts.push(i);
          numbers.push(updates.length+starts.length);
        }
      } else if(l.x<65 && (/^\d{1,3}$/.test(l.t) || (l.x>51.5 && l.h>=11 && /^\d{3} /.test(l.t)))) {
        const num=parseInt(l.t,10);
        const prev=group[i-1];
        const start=prev && prev.p===l.p && l.y-prev.y<10 && prev.x>70 && /^\d+$/.test(l.t) ? i-1 : i;
        starts.push(start);
        numbers.push(num);
      }
      if((/^(UPCOMINGEVENTS?(ANDOPENCALLS)?|ALSONOTED|WATCHITEM|OPENCONSULTATIONS?)$/.test(compact(l.t)) || /^Date-integrity warning/.test(l.t)) && l.x<72 ||
         monthly && /^Upcoming:/i.test(l.t)) extras.push(i);
    }
    const cuts=[...starts,...extras,group.length].sort((a,b)=>a-b);
    const preamble=group.slice(headerEnd,cuts[0]);
    const website=preamble.find(l=>/^Website:|^Sources?:|^https?:|^[\w.-]+\.[a-z]{2,}/i.test(l.t))?.t;
    sources.push({ref:section,name,website,context:join(preamble),urls:urls(preamble,doc),
      updates:numbers.map(num=>"u"+num),...span(group.slice(0,cuts[0]))});
    const block=(start:number)=>group.slice(start,cuts.find(c=>c>start));
    for(const start of extras) {
      const rows=block(start);
      supplemental.push({section,publisherHint:name,heading:rows[0].t,text:join(rows),urls:urls(rows,doc),...span(rows)});
    }
    for(const [idx,start] of starts.entries()) {
      const number=numbers[idx];
      const record=block(start);
      const rows=monthly?record:record.filter(l=>!(l.x<65 && l.t===String(number)));
      const metadata=rows.findIndex((l,i)=>i>0 && (monthly ? Math.abs(l.h-10.1)<.2 : l.h<9 && l.x>66));
      const title=join(rows.slice(0,metadata<0?1:metadata)).replace(monthly?/^$/:new RegExp("^"+number+"\\s+"),"");
      const label=metadata<0?[]:rows.slice(metadata).filter(l=>l.p===rows[metadata].p && l.y-rows[metadata].y<4);
      const labels=join(label);
      const dateLabel=labels.replace(/^(?:IN WINDOW|OUTSIDE WINDOW|\d{1,2}–\d{1,2} [A-Z]{3}(?= \d{1,2} ))\s+/,"")
        .replace(/^(\d{1,2}) ([A-Z]) ([A-Z]) ([A-Z]) 2 0 (\d) (\d)\b/,"$1 $2$3$4 20$5$6")
        .split(/\s+·/)[0].match(/^\d{1,2}(?:\s*[–-]\s*\d{1,2})? [A-Za-z]{3,9} 20\d\d\b/)?.[0] ?? labels;
      const values=dates(dateLabel);
      const detail=rows.slice(metadata<0?1:metadata+label.length);
      const citation=detail.findIndex(r=>/^(?:📎\s*)?Sources?\s*:/i.test(r.t));
      const links=urls(record,doc);
      const printed=citation<0 || links.length ? [] : printedAddresses(detail.slice(citation).map(l=>l.t).join("\n"));
      updates.push({kind:"updates" as const,ref:"u"+number,number:monthly?undefined:number,
        section,publisherHint:name,title,dateLabel,...values,labels,
        text:join(detail.slice(0,citation<0?undefined:citation)),citation: citation<0?"":join(detail.slice(citation)),
        fullText:record.map(l=>l.t).join("\n"),urls:links,printedAddresses:printed,...span(record)});
    }
  }
  return {updates,sources,supplemental};
}
