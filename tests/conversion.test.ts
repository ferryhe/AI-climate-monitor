import test from "node:test";
import assert from "node:assert/strict";
import {report,reconcile} from "../toolkit/pdf/report.ts";
import {reader} from "../toolkit/pdf/reader.ts";
import {dateFields} from "../toolkit/events/table.ts";
import {articles,printedAddresses} from "../toolkit/updates/records.ts";
import {coverage} from "../toolkit/registry/coverage.ts";
import {publicationIndex} from "../toolkit/registry/report.ts";
import {deduplicate} from "../toolkit/events/deduplicate.ts";
import {executive} from "../toolkit/summary/complete.ts";
import {parseCompanion} from "../toolkit/insight/companion.ts";
import type {Entry} from "../contracts/archive.ts";
import type {Layout,Line} from "../toolkit/pdf/layout.ts";

function line(p:number,x:number,y:number,t:string,h=10):Line {
  const word={x,y,t,h,w:50};
  return {...word,id:0,p,words:[word],links:[]};
}
function layout(lines:Line[]):Layout {
  lines.forEach((l,i)=>l.id=i);
  return {lines,annotations:[],pages:lines.at(-1)!.p,sha256:"a".repeat(64),
    raw:"Edition 18b\nOrganizations monitored: 1\nOrganizations with updates: 1\nNumbered updates 1"};
}
function sample() {
  const table=(p:number)=>["Date(s)","Event","Host","Relevance"].map((s,i)=>line(p,50+i*100,90,s,7));
  return layout([
    line(1,50,50,"Cover"),line(2,50,55,"Executive Summary",16),
    line(3,50,50,"Executive Summary",16),line(3,50,70,"Overview"),
    line(3,50,85,"MOST SIGNIFICANT DEVELOPMENTS"),line(3,60,110,"1"),line(3,90,110,"A finding"),
    line(3,90,130,"Narrative"),line(3,50,150,"CROSS-CUTTING THEMES"),line(3,50,165,"Keep this too"),
    line(4,50,50,"Key Dates",17),...table(4),
    line(4,50,120,"5 May 2027"),line(4,150,120,"Meeting"),line(4,250,120,"Committee"),
    line(4,350,120,"Continues"),line(4,50,136,"E V E N T",7),line(4,50,815,"Footer"),
    ...table(5),line(5,350,105,"over page"),
    line(5,50,155,"Sample Council (SC)",14),line(5,50,175,"example.org"),
    line(5,50,200,"1"),line(5,90,200,"<script>sample</script>"),line(5,90,220,"2 MAY 2027",8),
    line(5,90,240,"Details"),line(5,90,260,"Source: Sample"),
    line(5,50,300,"Appendix A",16),...["#","Body","Status","Basis"].map((s,i)=>line(5,50+i*100,320,s)),
    line(5,50,345,"1"),line(5,150,345,"Sample Council (SC)"),line(5,250,345,"Reported"),line(5,350,345,"Release"),
    line(5,50,385,"Appendix B",16),line(5,50,405,"Additional material")
  ]);
}

test("Repeated calendar items retain history and separate deadlines from meetings",()=>{
  const a={issue:"first",ref:"e1",source:"Example",title:"Annual meeting",dateLabel:"7 Mar 2027",category:"EVENT"};
  const b={...a,issue:"second",title:"Annual   meeting"};
  const c={...b,ref:"e2",category:"DEADLINE"};
  const d={...b,issue:"third",dateLabel:"9 Mar 2027",title:"Revised annual meeting"};
  const decisions=[{reason:"Corrected by the organizer",refs:["first/e1","third/e1"]}];
  assert.equal(deduplicate([a,b,c,d]).length,3);
  const combined=deduplicate([a,b,c,d],decisions);
  assert.equal(combined.length,2);
  assert.equal(combined[0].versions.length,3);
  assert.equal(combined[0].latest.dateLabel,"9 Mar 2027");
  assert.throws(()=>deduplicate([a,b,c],decisions),/Unknown/);
  assert.throws(()=>deduplicate([b,c],[{refs:["second/e1","second/e2"],reason:"Bad merge"}]),/same-issue/);
});

test("Summary tiles read down each column and a wrapped development keeps its full title",()=>{
  const doc=layout([line(3,50,50,"Executive Summary",16),line(3,50,74,"Introduction"),
    line(3,50,115,"50",24),line(3,180,115,"7",24),line(3,50,150,"Organizations"),line(3,180,150,"New"),
    line(3,50,165,"monitored"),line(3,180,165,"papers"),line(3,50,200,"Top Developments"),
    line(3,80,220,"Title",11),line(3,55,222,"1"),line(3,80,235,"continues",11),line(3,80,255,"Body",9)]);
  const parts=executive(doc.lines,doc);
  assert.equal(parts[0].text,"Introduction");
  assert.deepEqual(parts[0].metrics.map(m=>m.label),["Organizations monitored","New papers"]);
  assert.equal(parts.at(-1)?.title,"Title continues");
  assert.equal(parts.at(-1)?.text,"Body");
});

test("Four parts preserve evidence, repeated headers, a split row and later narrative",()=>{
  const r=report(sample(),"2027-05");
  assert.equal(r.common.edition,"18b");
  assert.equal(r.draft.restricted,true);
  assert.equal(r.events[0].text,"Continues over page");
  assert.equal(r.events[0].endPage,5);
  assert.equal(r.sourceData.publishers[0].registryRef,r.sourceData.coverage[0].ref);
  assert.equal(r.updates[0].section,r.sourceData.publishers[0].ref);
  assert.equal(r.summary.at(-1)?.text,"Keep this too");
  assert.deepEqual(r.validation.missingLinks,["u1"]);
  assert.equal(r.evidence.furniture.length,1);
  assert.ok(!reader(r,"report.pdf").includes("<script>sample</script>"));
});

test("Numbered reports also use larger publisher headings",()=>{
  const doc=sample();
  doc.lines.find(l=>l.t==="Sample Council (SC)")!.h=15.635;
  const label=doc.lines.find(l=>l.t==="2 MAY 2027")!;
  label.t="IN WINDOW 2 M A Y 2 0 2 7 NEWS";
  const update=report(doc,"2027-05").updates[0];
  assert.equal(update.publisherHint,"Sample Council (SC)");
  assert.equal(update.date,"2027-05-02");
  label.t="IN WINDOW LISTED 2 MAY 2027 WEBINAR";
  assert.equal(report(doc,"2027-05").updates[0].date,undefined);
});

test("Two-page highlights resolve to the main report without creating calendar rows",()=>{
  const url="https://example.org/notice";
  const first=["Edition 8 · Reporting period May · Full report: main.pdf","In brief","Overview",
    "Key events of the period","1. Notice — Read the terms.","Approaching — next 14 days",
    "1 May 2027 E V E N T Meeting — Council · carried from Ed. 7","Upcoming — 15 days to 3 months"];
  const second=["1 Jun 2027 EVENT Forum — Council","Beyond 3 months — watch list",
    "1 Sep 2027 EVENT Summit — Council","What needs a decision"];
  const doc=layout([...first.map((s,i)=>line(1,40,60+i*10,s)),...second.map((s,i)=>line(2,40,60+i*10,s)),
    ...["Closes","Item","Host","Decision for the CSC"].map((s,i)=>line(2,40+i*100,120,s)),
    ...["1 May 2027","Meeting","Council","Attend?"].map((s,i)=>line(2,40+i*100,150,s)),
    line(2,40,170,"Artificial Intelligence Disclaimer.")]);
  doc.raw=["Header",...first,"Footer\fHeader",...second,"Footer"].join("\n");
  doc.annotations.push({page:1,x:40,y:100,right:100,bottom:110,url});
  doc.lines[4].links=[0];
  const items=[{kind:"updates",title:"Notice",urls:[url],ref:"u1"},
    ...["Meeting","Forum","Summit"].map((title,i)=>({kind:"events",ref:"e"+(i+1),title,
      dateLabel:"1 "+["May","Jun","Sep"][i]+" 2027",category:"EVENT",source:"Council",host:"Council"}))] as Entry[];
  const result=parseCompanion(doc,"8","main.pdf",items);
  assert.deepEqual(result.sections.flatMap(s=>s.entries.map(p=>p.ref)),["u1","e1","e2","e3"]);
  assert.equal(result.decisions[0].ref,"e1");
  assert.throws(()=>parseCompanion(doc,"7","main.pdf",items),/edition/);
  assert.throws(()=>parseCompanion(doc,"8","other.pdf",items),/filename/);
  doc.raw=doc.raw.replace("Forum","Meeting");
  assert.throws(()=>parseCompanion(doc,"8","main.pdf",items),/Unmatched/);
});

test("Refuse gaps, broken calendar badges, orphan links and missing boundaries",()=>{
  assert.throws(()=>reconcile([{number:1},{number:3}],2,"test"),/numbering/);
  const d=sample();
  d.annotations.push({page:1,x:0,y:0,right:10,bottom:10,url:"https://example.org/"});
  assert.throws(()=>report(d,"2027-05"),/rectangles/);
  d.annotations=[];
  d.lines.find(l=>l.t==="E V E N T")!.words[0].h=10;
  assert.throws(()=>report(d,"2027-05"),/category mismatch/);
  d.lines=d.lines.filter(l=>l.t!=="Appendix A");
  assert.throws(()=>report(d,"2027-05"),/boundaries/);
});

test("Calendar keeps qualifications and distinguishes registration from comments",()=>{
  assert.equal(dateFields("1 Jun–3 Jul 2027 REVIEW").endDate,"2027-07-03");
  assert.equal(dateFields("2 Jul 2027 (registration closes 12 Jun) DEADLINE").date,"2027-07-02");
  assert.equal(dateFields("2 Jul 2027 — INFERRED YEAR EVENT").date,undefined);
  assert.equal(dateFields("Q4 2027 W A T C H").dateLabel,"Q4 2027");
  assert.deepEqual(printedAddresses("Source: example.org/long-pa\nth/"),["example.org/long-path/"]);
});

test("Monthly issue retains split heading, orphan abbreviation, publication and unnumbered citation",()=>{
  const doc=layout([line(1,65,60,"Sample",17),line(1,480,62,"SC"),line(1,65,88,"Council",17),
    line(1,83.6,130,"First title",12.8),line(1,83.6,146,"May 2027",10.1),
    line(1,83.6,162,"Text"),line(1,83.6,179,"Source: Sample")]);
  const body=articles(doc.lines,doc,true);
  assert.equal(body.sources[0].name,"Sample Council SC");
  assert.equal(body.updates[0].citation,"Source: Sample");
  const quiet=layout([line(1,50,60,"Organization"),line(1,150,60,"Abbreviation"),line(1,250,60,"Notes"),
    line(1,50,90,"Sample"),line(1,150,90,"S"),line(1,250,90,"None"),line(1,150,150,"OT"),
    line(2,50,60,"Other"),line(2,250,60,"Quiet")]);
  assert.deepEqual(coverage(quiet.lines,quiet,true).map(r=>r.abbreviation),["S","OT"]);
  const index=layout([line(1,350,50,"Source"),line(1,50,58,"Organization"),line(1,150,58,"Publication / Output"),
    line(1,250,58,"Date"),line(1,350,66,"Link"),line(1,50,100,"SC"),line(1,350,100,"Link"),
    line(2,150,75,"Report"),line(2,250,75,"May 2027")]);
  assert.equal(publicationIndex(index.lines,index)[0].title,"Report");
});
