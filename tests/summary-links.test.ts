import test from "node:test";
import assert from "node:assert/strict";
import type {Entry} from "../contracts/archive.ts";
import {attachSummaryLinks} from "../toolkit/dashboard/links.ts";

test("Summary sources stay with their own item, even on the same date",()=>{
  const summary:Entry={issue:"A",ref:"section-9",kind:"summary",title:"TIME-SENSITIVE ITEMS",
    text:"14 Jan — webinar. 14 Jan — release. 15 Jan — watch.",source:"",country:"ZZ",host:"",
    dateLabel:"",category:"",urls:[],metrics:[],page:1,endPage:1};
  const webinar="https://example.org/webinar",release="https://example.org/release";
  const records=new Map<string,Entry>([
    ["A/section-9",summary],
    ["A/s1",{...summary,ref:"s1",number:1,title:"Development",text:"News"}],
    ["A/u1",{...summary,ref:"u1",kind:"updates",title:"Webinar",urls:[webinar]}],
    ["A/e1",{...summary,ref:"e1",kind:"events",title:"Release"}],
    ["B/u2",{...summary,issue:"B",ref:"u2",kind:"updates",urls:[webinar]}]
  ]);
  const links={"A/u1":{url:webinar,via:"Original source"},"A/e1":{url:release,via:"Same event · B"},
    "B/u2":{url:webinar,via:"Original source"}};
  attachSummaryLinks(records,links,{
    "A/section-9":[{start:"14 Jan — webinar",refs:["u1"]},{start:"14 Jan — release",refs:["e1"]},
      {start:"15 Jan",refs:[]}],
    "A/s1":[{start:"News",refs:["u1","e1","u1"]}]
  });
  assert.deepEqual(summary.summaryLinks?.map(p=>[summary.text.slice(p.start,p.start+6),p.links.map(l=>l.url)]),
    [["14 Jan",[webinar]],["14 Jan",[release]],["15 Jan",[]]]);
  assert.deepEqual(records.get("A/s1")?.summaryLinks?.[0].links.map(l=>l.url),[webinar,release]);
  for(const start of ["14 Jan","missing","15 Jan"])
    assert.throws(()=>attachSummaryLinks(records,links,{"A/section-9":[{start,refs:[]}]}),/boundaries/);
  attachSummaryLinks(records,links,{"A/s1":[{start:"News",refs:["B/u2"]}]});
  assert.equal(records.get("A/s1")?.summaryLinks?.[0].links[0].url,webinar);
  assert.equal(records.get("A/s1")?.summaryLinks?.[0].links[0].related,true);
  for(const ref of ["u2","section-9"])
    assert.throws(()=>attachSummaryLinks(records,links,{"A/s1":[{start:"News",refs:[ref]}]}),/Missing summary source/);
});
