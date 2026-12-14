import {compact,span,urls,join,type Line,type Layout} from "../pdf/layout.ts";
import {intervals} from "../pdf/sections.ts";

function overviewMetrics(lines:Line[]) {
  const start=lines.findIndex(l=>l.h>=18);
  if(start<0)return {body:lines,metrics:[]};
  const digits=lines.slice(start).filter(l=>l.p===lines[start].p && Math.abs(l.y-lines[start].y)<4 && l.h>=18);
  if(digits.length<2)return {body:lines,metrics:[]};
  const cols=digits.map(()=>[] as Line[]);
  for(const l of lines.slice(start+digits.length)){
    const i=digits.findIndex(d=>Math.abs(d.x-l.x)<12);
    if(i<0)throw Error("Unknown executive summary metric column on page "+l.p);
    cols[i].push(l);
  }
  return {body:lines.slice(0,start),metrics:digits.map((line,i)=>({
    value:line.t,label:join(cols[i]).replace(/- ([a-z])/g,"-$1"),lineIds:[line.id,...cols[i].map(l=>l.id)]
  }))};
}
function paragraphs(lines:Line[]) {
  return lines.map((line,i)=>{
    if(!i)return line.t;
    const prev=lines[i-1];
    if(prev.p===line.p && line.y-prev.y>prev.h*1.72)return "\n\n"+line.t;
    return (prev.t.endsWith("-") && /^[a-z]/.test(line.t)?"":" ")+line.t;
  }).join("");
}

export function executive(lines:Line[],doc:Layout) {
  const cuts=[0];
  const heading=/^(MOSTSIGNIFICANTDEVELOPMENTS|TOPDEVELOPMENTS|⚠?TIME-SENSITIVEITEMS|CROSS-CUTTINGTHEMES|NOTABLYQUIET|NOTEONCOVERAGE|COVERAGEAND|REVISIONNOTE)/;
  const numbers=new Map<number,string>();
  for(const [i,l] of lines.entries()) {
    if(i && heading.test(compact(l.t)) && l.t.length<115) cuts.push(i);
    if(!/^[1-9]\d?$/.test(l.t) || l.h>12 || l.x>118) continue;
    const previous=lines[i-1];
    const start=previous?.p===l.p && l.y-previous.y<8 && previous.x>l.x? i-1:i;
    cuts.push(start);
    numbers.set(lines[start].id,l.t);
  }
  const parts=intervals(lines,[...new Set(cuts)].sort((a,b)=>a-b));
  return parts.map((part,i)=>{
    const number=numbers.get(part[0].id);
    const text=part.filter(l=>l.t!==number);
    let end=1;
    if(number)while(end<text.length && Math.abs(text[end].h-text[0].h)<0.1)end++;
    const {body,metrics}=i===0?overviewMetrics(text.slice(end)):{body:text.slice(end),metrics:[]};
    const title=join(text.slice(0,end));
    const known:Record<string,string>={
      NOTABLYQUIET:"Notably quiet", "COVERAGEANDDE-DUPLICATIONNOTE":"Coverage and de-duplication note"
    };
    return {kind:"summary" as const,ref:number?"s"+number:i===0?"overview":"section-"+(i+1),
      number:number?Number(number):undefined,title:known[compact(title)]??title,text:paragraphs(body),metrics,
      fullText:part.map(l=>l.t).join("\n"),urls:urls(part,doc),...span(part)};
  });
}
