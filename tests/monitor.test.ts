import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {validateCatalog,validateEdition,validateSources,type Edition} from "../contracts/index.ts";
import {checkout,read} from "../toolkit/workspace.ts";
import {extract} from "../toolkit/pdf/index.ts";
import {dates} from "../toolkit/pdf/model.ts";
import {resolveDraft} from "../toolkit/pdf/resolve.ts";
import {brief} from "../toolkit/insight/index.ts";
import {freeze,approve} from "../toolkit/edition/index.ts";
import {bundle} from "../toolkit/release/index.ts";
import {rowsFor,counts,matches} from "../web/explorer/index.ts";

const profile={id:"org",name:"Organization",url:"https://example.org/",country:"CA"};
const sources=[profile];
const fixture=[
  "Executive Summary\nFirst overview\nMOST SIGNIFICANT DEVELOPMENTS\n1    A finding\nDetails",
  "Key Dates\nDATE (S)             EVENT                          HOST            RELEVANCE\n  3–5 Apr 2026       Spring meeting                 Org             Read agenda\n  Q4 2026            Next meeting                   Org             Date pending",
  "Example\nexample.org\nU P D A T E S\n 1     Test update\n       2 MAR 2026   NEWS\n       Important facts\n       Source: Example",
  "Appendix A\n 2     Exclude"
].join("\f");
const draft=extract(fixture," 3 Annotation https://example.org/\n 3 Annotation https://example.org/","2026-03","d".repeat(64));
const review={reportUrl:"https://example.org/march.pdf",selected:[{ref:"u1",url:profile.url,sourceId:"org"}],
  insight:[{target:"u1",reason:"Check the report."}]};
const edition=resolveDraft(draft,review,sources);

test("All public editions resolve sources, geography, insight and local PDFs",()=>{
  const catalog=read("tests/fixtures/catalog.json");
  validateCatalog(catalog);
  for (const m of catalog.months) {
    const e=read("tests/fixtures/months/"+m+".json");
    validateEdition(e,catalog.sources);
    assert.equal(e.month,m);
    if (e.reportUrl?.startsWith("reports/")) assert.equal(readFileSync(join(checkout,"docs",e.reportUrl)).subarray(0,5).toString(),"%PDF-");
    for (const v of ["updates","summary","events","insight","sources"] as const) {
      const rows=rowsFor(v,e,catalog.sources);
      assert.equal([...counts(rows,"country").values()].reduce((a,b)=>a+b,0),rows.length);
      for (const row of rows)
        assert.ok(matches(rows,row.source.name,row.source.id,row.source.country).includes(row));
    }
    const events:string[]=rowsFor("events",e,catalog.sources).map(r=>r.item!.date);
    assert.deepEqual(events,[...events].sort());
  }
});
test("PDF sections, page links, uncertainty, ranges and original page retained",()=>{
  assert.deepEqual(draft.candidates.map(c=>c.ref),["u1","overview","s1","e1","e2"]);
  assert.equal(draft.candidates[3].endDate,"2026-04-05");
  assert.equal(draft.candidates[4].date,undefined);
  assert.equal(draft.pageLinks[3].length,1);
  assert.equal(edition.items[0].page,3);
  assert.equal(edition.items[0].text,"Important facts");
  assert.deepEqual(dates("31 Feb 2025"),{});
  assert.throws(()=>resolveDraft(draft,{...review,selected:[{...review.selected[0],ref:"e2"}]},sources),/invalid text/i);
  assert.throws(()=>extract("unrecognized","","2026-01","a"));
});
test("Internal evidence cannot pass resolution or the public schema",()=>{
  const internal=extract("N O T F O R E X T E R N A L\n"+fixture,"","2026-03","a");
  assert.throws(()=>resolveDraft(internal,review,sources),/Restricted/);
  assert.throws(()=>validateEdition({...edition,localPath:"private"},sources));
  assert.throws(()=>validateEdition({...edition,items:[{...edition.items[0],raw:"private"}]},sources));
  assert.throws(()=>approve("a".repeat(64),""));
});
test("Older report formats skip the contents page and keep separate item numbers",()=>{
  const old=extract([
    "Distributed to volunteers\nTable of Contents\nExecutive Summary\nKey Dates\nAppendix A",
    "Executive Summary\nContext\nMOST SIGNIFICANT DEVELOPMENTS\n          1    Finding\nEvidence",
    "Website: example.org\nUPDATES\n   1\n     Issue\n       IN WINDOW      3 MAR 2026     REPORT\n       Detail\n       📎 Source: Example",
    "   2\n     Notice\n       OPEN CONSULTATION     CLOSES 25 SEP 2026     NOTICE\n       Commentary"
  ].join("\f"),"","2026-03","a");
  assert.equal(old.restricted,true);
  assert.deepEqual(old.candidates.map(r=>r.ref),["u1","u2","overview","s1"]);
  assert.equal(old.candidates[0].date,"2026-03-03");
  assert.equal(old.candidates[0].text,"Detail");
  assert.equal(old.candidates[1].date,undefined);
  assert.equal(old.candidates[2].text,"Context");
});
test("Registry, IDs, date validity, links and monthly insight references",()=>{
  assert.throws(()=>validateSources([profile,profile]));
  assert.throws(()=>validateSources([{...profile,url:"javascript:alert(1)"}]));
  assert.throws(()=>validateEdition(edition,[]));
  assert.throws(()=>validateEdition({...edition,reportUrl:"../internal.pdf"},sources));
  assert.doesNotThrow(()=>validateEdition({...edition,reportUrl:undefined},sources));
  assert.throws(()=>validateEdition({...edition,reportUrl:""},sources));
  assert.throws(()=>validateEdition({...edition,items:[...edition.items,...edition.items]},sources));
  assert.throws(()=>validateEdition({...edition,insight:[{target:"missing",reason:"why"}]},sources));
  assert.throws(()=>validateEdition({...edition,items:[{...edition.items[0],date:"2026-02-29"}]},sources));
});
test("Evidence briefing excludes past events and keeps upcoming dates",()=>{
  const events=["2026-02-02","2026-05-08","2026-04-01"].map((date,i)=>({...edition.items[0],date,id:"e"+i,kind:"events" as const}));
  const shortlist=brief({...edition,items:[...events,...edition.items]});
  assert.deepEqual(shortlist.dates.map(d=>d.id),["e2","e1"]);
  assert.equal(shortlist.reports.length,1);
});
test("Release includes only referenced profiles and detects changed evidence",()=>{
  const a=freeze(edition,[profile,{...profile,id:"hidden"}]);
  assert.deepEqual(a.snapshot,sources);
  assert.equal(a.revision,freeze(edition,sources).revision);
  assert.notEqual(a.revision,freeze(edition,[{...profile,name:"Changed"}]).revision);
  assert.equal(bundle([a]).catalog.sources.length,1);
  assert.throws(()=>bundle([a,a]),/Duplicate month/);
  assert.throws(()=>bundle([{...a,edition:{...edition,sample:true} as Edition}]));
});
