import {clean,compact,dates,type Page,type Candidate} from "../pdf/model.ts";

export function events(pages: Page[]) {
  const out: Candidate[]=[];
  let active=false;
  for (const {page,lines} of pages) {
    if (lines.some(line=>["KEYDATES","EVENTS"].includes(compact(line)))) active=true;
    if (!active) continue;
    if (lines.some(line=>compact(line)==="UPDATES")) break;
    const header=lines.find(l=>/E\s*V\s*E\s*N\s*T\s+HOST\s+R/i.test(l));
    if (!header) continue;
    const title=header.search(/E\s*V\s*E\s*N\s*T/i);
    const host=header.indexOf("HOST");
    const reason=header.indexOf("R",host);
    if (title<1 || host<title || reason<host) continue;
    let current: Candidate | undefined;
    for (const line of lines.slice(lines.indexOf(header)+1)) {
      const label=clean(line.slice(0,title-1));
      if (/\b20\d\d\b/.test(label)) {
        current={kind:"events",ref:"e"+(out.length+1),page,title:"",text:"",
          dateLabel:label,...dates(label)};
        out.push(current);
      }
      if (!current) continue;
      current.title=clean(current.title+" "+line.slice(title-1,host-1));
      current.publisherHint=clean((current.publisherHint || "")+" "+line.slice(host-1,reason-1));
      current.text=clean(current.text+" "+line.slice(reason-1));
    }
  }
  return out;
}
