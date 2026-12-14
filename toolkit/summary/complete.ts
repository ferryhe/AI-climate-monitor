import {compact,span,urls,join,type Line,type Layout} from "../pdf/layout.ts";
import {intervals} from "../pdf/sections.ts";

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
    const first=text[0];
    return {kind:"summary" as const,ref:number?"s"+number:i===0?"overview":"section-"+(i+1),
      number:number?Number(number):undefined,title:first.t,text:join(text.slice(1)),
      fullText:part.map(l=>l.t).join("\n"),urls:urls(part,doc),...span(part)};
  });
}
