import {compact,content,type Layout,type Line} from "./layout.ts";

export function splitReport(doc:Layout) {
  const lines=doc.lines.filter(content);
  const first=doc.raw.split("\f")[0];
  const edition=first.match(/Edition\s+([0-9]+[a-z]?)/i)?.[1];
  const monthly=!edition && /Monthly Climate Risk Intelligence Report/i.test(first);
  if(!edition && !monthly) throw Error("Unknown report family. Review the PDF layout.");
  const count=(field:string)=>Number(compact(first).match(new RegExp(field+"(\\d+)"))?.[1]);
  const expectedUpdates=count("NUMBEREDUPDATES");
  const expectedSources=count("ORGANI[ZS]ATIONSMONITORED:?");
  const withUpdates=count("ORGANI[ZS]ATIONSWITHUPDATES:?");
  const summary=lines.findIndex(l=>l.p>2 && l.h>13 && compact(l.t)==="EXECUTIVESUMMARY");
  const calendar=lines.findIndex((l,i)=>i>summary && l.h>13 && /^KEYDATES/.test(compact(l.t)));
  const body=lines.findIndex((l,i)=>i>calendar && l.h>=13 && l.x<=74 && l.t.length>6 &&
    (/^Organi[zs]ation Sections/i.test(l.t) || l.h<=15));
  const appendix=lines.findIndex((l,i)=>i>body && l.h>13 && /^Appendix A\b/i.test(l.t));
  const second=lines.findIndex((l,i)=>i>appendix && l.h>13 && /^Appendix B\b/i.test(l.t));
  if(summary<0 || calendar<0 || body<0 || appendix<0 || second<0 || !expectedSources || (!expectedUpdates && !monthly))
    throw Error("Missing report boundaries or cover totals: "+[summary,calendar,body,appendix,second,expectedUpdates,expectedSources].join(","));
  const sections={front:lines.slice(0,summary),summary:lines.slice(summary,calendar),dates:lines.slice(calendar,body),
    body:lines.slice(body,appendix),appendixA:lines.slice(appendix,second),other:lines.slice(second)};
  return {edition:edition || "monthly",monthly,expectedUpdates,expectedSources,withUpdates,sections};
}
export function intervals(lines:Line[],starts:number[]) {
  return starts.map((i,n)=>lines.slice(i,starts[n+1]));
}
