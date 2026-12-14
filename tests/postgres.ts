import assert from "node:assert/strict";
import {migrate,sql} from "../toolkit/storage/index.ts";
import {registry,register} from "../toolkit/registry/index.ts";
import {submit,approve,saveIntake} from "../toolkit/edition/index.ts";
import {stage} from "../toolkit/release/index.ts";
import {read} from "../toolkit/workspace.ts";
import {join} from "node:path";
import {validateEdition} from "../contracts/index.ts";
import {importHistory} from "../toolkit/dashboard/database.ts";

if (process.env.PGDATABASE !== "climate_ci" || process.env.CLIMATE_PSQL !== "1")
  throw Error("Run this integration test only on a disposable climate_ci database");
if (sql("SELECT current_database();")!=="climate_ci" || sql("SELECT to_regnamespace('climate') IS NULL;")!=="t")
  throw Error("Expected a clean disposable database");

migrate();migrate();
const profile={id:"demo",name:"Example",country:"ZZ",url:"https://example.org/"};
register([profile]);register([profile]);
assert.deepEqual(registry(),[profile]);
const draft={sha256:"c".repeat(64),month:"2025-04",restricted:true,pages:1,pageLinks:{},
  sources:{publishers:[{ref:"publisher-1",name:"Local only"}],coverage:[{ref:"registry-1",name:"Quiet source"}]},
  candidates:[{ref:"u1",title:"Private",kind:"updates" as const,text:"Confidential",page:1}]};
saveIntake(draft);saveIntake(draft);
assert.equal(sql("SELECT count(*) FROM climate.candidates;"),"1");
assert.equal(sql("SELECT count(*) FROM climate.intake_sources;"),"2");
const copies=["a","b"].map(key=>({...draft,sha256:key.repeat(64),
  candidates:[...draft.candidates,{ref:"e1",kind:"events" as const,title:"Meeting",page:1,text:"Day "+key},
    {ref:"s1",kind:"summary" as const,title:"Summary",page:1,text:"Detail"}]}));
const versions=copies.map(d=>({issue:d.sha256,ref:"e1"}));
const groups=[{id:"meeting",latest:versions[1],versions}];
assert.throws(()=>importHistory(copies,[]),/membership/);
const batch=importHistory(copies,groups);
assert.deepEqual(batch,importHistory(copies,groups));
assert.equal(sql("SELECT evidence->>'text' FROM climate.private_dates;"),"Day b");
assert.equal(sql("SELECT jsonb_array_length(history) FROM climate.private_dates;"),"2");
const edition={month:"2025-04",reportUrl:"https://example.org/monthly.pdf",items:[
  {id:"r1",kind:"events",title:"Meeting",sourceId:"demo",text:"Evidence",date:"2025-05-10",url:profile.url}
],insight:[{target:"r1",reason:"Check timing."}]};
const first=submit(edition);
assert.equal(submit(edition),first);
assert.throws(()=>stage());
approve(first,"--public");approve(first,"--public");
assert.equal(sql("SELECT count(*) FROM climate.release_history;"),"1");
assert.equal(sql("SELECT item_date FROM climate.records;"),"2025-05-10");
register([{...profile,name:"New name"}]);
const second=submit({...edition,insight:[]});
assert.notEqual(first,second);
assert.equal(sql("SELECT revision FROM climate.published;"),first);
const dir=stage();
assert.deepEqual(read(join(dir,"catalog.json")),{version:1,months:["2025-04"],sources:[profile]});
const published=read(join(dir,"months/2025-04.json"));
validateEdition(published,[profile]);
assert.deepEqual(published,edition);
approve(second,"--public");
assert.equal(sql("SELECT revision FROM climate.published;"),second);
console.log("PostgreSQL import, deduplication, approval isolation and staged export passed.");
