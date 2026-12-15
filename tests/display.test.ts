import test from "node:test";
import assert from "node:assert/strict";
import {inPeriod,localDay,multipleWindows} from "../web/events/filters.ts";
import {evidenceUrls} from "../web/shared/disclosures.ts";
import {checkHighlights,shortlist} from "../toolkit/insight/highlights.ts";
import type {Dashboard} from "../toolkit/dashboard/data.ts";

test("Source evidence shows each distinct web link once in report order",()=>{
  const first="https://example.org/notice.pdf",second=first+"#page=3";
  assert.deepEqual(evidenceUrls([first," https://EXAMPLE.org:443/notice.pdf ",second,first,
    "javascript:alert(1)","https://guest:password@example.org","https://","file:///private"]),[first,second]);
});

test("Calendar includes the local day and active ranges while isolating uncertain dates",()=>{
  const day=localDay(new Date(2025,2,1,23,59));
  assert.equal(day,"2025-03-01");
  const rows=[{date:day},{date:"2025-02-28",endDate:day},{date:"2025-03-02"},
    {date:"2025-02-28"},{dateLabel:"March"},{dateLabel:"SUPERSEDED"}];
  const scope=(period:string)=>rows.filter(row=>inPeriod(row,period,day));
  assert.deepEqual(scope("upcoming"),rows.slice(0,3));
  assert.deepEqual(scope("past"),[rows[3],rows[5]]);
  assert.deepEqual(scope("uncertain"),[rows[4]]);
  assert.deepEqual(scope("all"),rows);
});

test("Separate windows sort by first start and leave upcoming after the last day",()=>{
  const label="17-18 Mar, 22-23 Mar, 5-6 Apr and 8-9 Apr 2027";
  const span=multipleWindows(label)!;
  assert.equal(span.date,"2027-03-17");
  assert.equal(span.endDate,"2027-04-09");
  assert.equal(span.windows.length,4);
  for(const today of ["2027-03-01","2027-03-20","2027-04-09"]){
    assert.ok(inPeriod(span,"upcoming",today));
    assert.ok(!inPeriod(span,"uncertain",today));
  }
  assert.ok(!inPeriod(span,"upcoming","2027-04-10"));
  assert.ok(inPeriod(span,"past","2027-04-10"));
  for(const other of ["19 Jan 2027 (inferred year)","Aug–Nov 2026","1–3 Mar 2027",
    "5–6 Apr and 1–2 Mar 2027","1–2 Feb and 29–30 Feb 2027",label+" (derived)"])
    assert.equal(multipleWindows(other),undefined);
});

test("Highlights are tied to one PDF and preserve the distinction between updates and dates",()=>{
  const items=[
    {ref:"overview",kind:"summary",title:"Rainfall",text:"Floods"},
    {ref:"u1",kind:"updates",title:"Rainfall extremes"},
    {ref:"u2",kind:"updates",title:"Other news"},
    {ref:"e1",kind:"events",title:"Floods consultation",date:"2025-02-01",category:"DEADLINE"},
    {ref:"e2",kind:"events",title:"Annual meeting",date:"2024-12-01"}
  ] as const;
  const issues:Dashboard["issues"]=[{issue:"test",month:"2025-01",label:"Example",edition:"1",sources:[],
    pdf:"sample.pdf",review:"review.html",items:items.map(i=>({
      issue:"test",page:1,endPage:1,text:"",source:"Example",country:"ZZ",host:"Example",urls:[],number:undefined,
      category:"",dateLabel:"",date:undefined,endDate:undefined,metrics:[],citation:"",labels:"",...i
    }))}];
  const list=shortlist(issues[0]);
  assert.deepEqual(list.dates.map(x=>x.ref),["e1"]);
  assert.equal(list.updates[0].ref,"u1");
  const b={issue:"test",introduction:"Rainfall extremes",dates:[{ref:"e1",reason:"Comment."}],
    updates:[{ref:"u1",reason:"Compare rainfall."}]};
  assert.deepEqual(checkHighlights(issues,[b]),[b]);
  const auto=checkHighlights([{...issues[0],items:issues[0].items.map(i=>({...i,text:i.text||"Evidence ".repeat(30)}))}],
    [{issue:"test",auto:true}])[0];
  assert.deepEqual(auto.dates.map(x=>x.ref),["e1"]);
  assert.equal(auto.introduction,"Floods");
  assert.ok(auto.updates.every(x=>x.reason.length<=180&&x.reason.endsWith("…")));
  for(const invalid of [{issue:"other"},{dates:b.updates},{updates:b.updates.concat(b.updates)},
    {introduction:" "},{dates:[{ref:"e1",reason:"x".repeat(181)}]}]){
    assert.throws(()=>checkHighlights(issues,[{...b,...invalid}]));
  }
});
