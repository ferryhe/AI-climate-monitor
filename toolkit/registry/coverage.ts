import {compact,columns,span,urls,type Layout,type Line} from "../pdf/layout.ts";
import {intervals} from "../pdf/sections.ts";

// Retain the full status and evidence for quiet, unavailable and discontinued sources.
export function coverage(lines:Line[],doc:Layout,monthly:boolean) {
  const header=lines.findIndex(l=>monthly?l.t==="Organization":l.t==="#");
  if(header===-1) throw Error("Coverage header not recognized");
  const fields=lines.slice(header,header+(monthly?3:4)).map(l=>l.x);
  const rows:Line[]=[];
  for(let i=header;i<lines.length;i++) {
    const l=lines[i];
    if(!monthly && /^Summary:/i.test(l.t) && l.w>200) break;
    if(monthly && l.t.startsWith("IAA Climate & Sustainability")) break;
    if(monthly ? l.t==="Organization" && lines[i+1]?.t==="Abbreviation" : l.t==="#") {
      i+=fields.length-1;
      continue;
    }
    rows.push(l);
  }
  const starts:number[]=[];
  let prev:Line|undefined;
  for(const [i,l] of rows.entries()) {
    if(l.x>fields[0]+1.5 || (!monthly && !/^\d{1,2}$/.test(l.t))) continue;
    if(!monthly || !prev || prev.p!==l.p || l.y-prev.y>23) {
      let start=i;
      while(start>0 && rows[start-1].p===l.p && l.y-rows[start-1].y<5) start--;
      // A short abbreviation sometimes sits alone before a page break.
      const carry=rows[start-1];
      if(monthly && carry && carry.p<l.p && Math.abs(carry.x-fields[1])<2 &&
        rows[start-2]?.y<carry.y-20) start--;
      starts.push(start);
    }
    prev=l;
  }
  return intervals(rows,starts).map((group,i)=>{
    const cells=columns(group,fields);
    const [id,name,status,basis]=monthly?[String(i+1),cells[0],"Listed in Appendix B",cells[2]]:cells;
    return {ref:"registry-"+id,number:Number(id),name,abbreviation:monthly?cells[1]:undefined,status,
      statusKey:compact(status),basis,urls:urls(group,doc),...span(group)};
  });
}
