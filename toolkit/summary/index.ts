import {clean,compact,type Page,type Candidate} from "../pdf/model.ts";

export function summary(pages: Page[]) {
  const out: Candidate[]=[];
  let active=false;
  let numbered=false;
  let current: Candidate | undefined;
  for (const {page,lines} of pages) {
    if (lines.some(l=>compact(l)==="TABLEOFCONTENTS")) continue;
    for (const line of lines) {
      const heading=compact(line);
      if (heading==="EXECUTIVESUMMARY") {
        active=true;
        current={kind:"summary",ref:"overview",page,title:"Executive summary",text:""};
        out.push(current); continue;
      }
      if (!active) continue;
      if (heading==="KEYDATES" || heading==="UPDATES" || heading.includes("TIME-SENSITIVEITEMS")) return out;
      if (heading==="MOSTSIGNIFICANTDEVELOPMENTS") { numbered=true;current=undefined;continue; }
      if (/^\s*\d+\s{3,}\d+\s{3,}\d+/.test(line)) {current=undefined;continue;}
      const start=numbered && /^ {0,12}(\d{1,2})\s{2,}(.+)/.exec(line);
      if (start) {
        current={kind:"summary",ref:"s"+start[1],page,title:clean(start[2]),text:""};
        out.push(current);
      } else if (current) current.text=clean(current.text+" "+line);
    }
  }
  return out;
}
