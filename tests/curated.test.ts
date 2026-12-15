import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readdirSync,unlinkSync,rmdirSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import type {DateCollection,DateReview} from "../contracts/archive.ts";
import type {Dashboard} from "../toolkit/dashboard/data.ts";
import {curatedDates,reviewDates} from "../toolkit/events/curated.ts";
import {dateSection,dateStatus} from "../web/events/filters.ts";

test("Partial windows expire at their own precision and closed decisions take priority",()=>{
  const forecast:DateReview={category:"PUBLICATION",status:"Estimated",until:"2027-02"};
  assert.equal(dateSection(forecast,"2027-02-28"),"watch");
  assert.equal(dateSection(forecast,"2027-03-01"),"history");
  assert.equal(dateStatus(forecast,"history"),"Window passed · outcome unverified");
  assert.equal(dateSection({...forecast,status:"Long-term target",until:"2027"},"2027-12-31"),"watch");
  assert.equal(dateSection({...forecast,status:"Superseded"},"2026-12-15"),"history");
  assert.equal(dateSection({...forecast,status:"Unscheduled",until:undefined},"2030-01-01"),"watch");
});

test("Review decisions preserve original versions, validate release evidence and reuse the checked database",t=>{
  const folder=mkdtempSync(join(tmpdir(),"climate-dates-"));
  t.after(()=>{
    for(const file of readdirSync(folder))unlinkSync(join(folder,file));
    rmdirSync(folder);
  });
  const latest={issue:"b",ref:"e1",title:"Series",dateLabel:"2-3 Feb and 9-10 Mar 2027",category:"WATCH"};
  const data={events:[{id:"a/e3",versions:[{...latest,issue:"a",ref:"e3"},latest],latest}],
    issues:[{items:[{issue:"b",ref:"u2",kind:"updates"}]}]} as unknown as Dashboard;
  const original=structuredClone(data);
  const review:DateCollection={asOf:"2026-12-15",entries:{"b/e1":{category:"EVENT",status:"Scheduled"}}};
  assert.throws(()=>curatedDates({folder,data}),/pending-dates/);
  const [row]=reviewDates(data,review);
  assert.deepEqual(row.versions,["a/e3","b/e1"]);
  assert.equal(row.review.date,"2027-02-02");
  assert.equal(dateSection(row.review,"2027-03-10"),"upcoming");
  assert.equal(dateSection(row.review,"2027-03-11"),"history");
  assert.equal(dateStatus(row.review,"history"),"Date passed");
  const inferred=structuredClone(data);
  Object.assign(inferred.events[0].latest,{date:"2027-01-19",dateLabel:"19 Jan 2027 (inferred year)"});
  assert.throws(()=>reviewDates(inferred,review),/b\/e1/);
  const decision:DateReview={category:"PUBLICATION",status:"Published",date:"2026-12-10",dateLabel:"10 Dec",note:"Released"};
  review.entries["b/e1"]=decision;
  assert.throws(()=>reviewDates(data,review),/b\/e1/);
  decision.updates=["b/e1"];
  assert.throws(()=>reviewDates(data,review),/b\/e1/);
  decision.updates=["b/u2"];
  writeFileSync(join(folder,"date-review.json"),JSON.stringify(review));
  const first=curatedDates({folder,data});
  assert.equal(first.totals[0].section,"history");
  assert.deepEqual(first.curated,review);
  assert.equal(curatedDates({folder,data}).output,first.output);
  assert.deepEqual(data,original);
});
