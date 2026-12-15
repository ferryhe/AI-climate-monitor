import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {digest,read} from "../toolkit/workspace.ts";
import type {ArchiveIndex,DateCollection,Entry,Selections,Profile} from "../contracts/archive.ts";

const root="docs/data/";
const index=read(root+"catalog.json") as ArchiveIndex;
function part<T>(key:string):T{
  const file=index.files[key];
  assert.match(file,/^[a-z0-9-]+-[0-9a-f]{12}\.bin$/);
  const text=gunzipSync(readFileSync(root+"archive/"+file)).toString("utf8");
  assert.equal(file,key+"-"+digest(text).slice(0,12)+".bin");
  assert.doesNotMatch(text,/local-information|@gmail\.com|file:\/\/|[A-Z]:\\\\|[a-f0-9]{64}|Report-Archive\.html/i);
  return JSON.parse(text) as T;
}

test("Public archive pages, search and geographic indexes agree",{skip:index.version!==2},()=>{
  assert.deepEqual(readdirSync(root+"archive").sort(),Object.values(index.files).sort());
  assert.equal(index.first.length,Math.min(15,index.rows.length));
  const updates=[...index.first];
  for(let n=1;n<Math.ceil(index.rows.length/15);n++){
    const rows=part<Entry[]>("page-"+n);
    assert.equal(rows.length,Math.min(15,index.rows.length-n*15));
    updates.push(...rows);
  }
  assert.equal(updates.length,index.rows.length);
  assert.equal(new Set(updates.map(x=>x.issue+"/"+x.ref)).size,updates.length);
  const searchable=new Set<number>();
  for(const d of index.editions){
    for(const [i,text] of part<[number,string][]>("search-"+d.issue)){
      assert.equal(updates[i].issue,d.issue);
      assert.ok(text.includes(updates[i].title.toLowerCase()));
      assert.ok(!searchable.has(i));searchable.add(i);
    }
  }
  assert.equal(searchable.size,updates.length);
  updates.forEach((x,i)=>{
    const [edition,ref,source,day]=index.rows[i];
    assert.equal(x.issue,index.editions[edition].issue);
    assert.equal(x.ref,"u"+ref);
    assert.deepEqual([x.source,x.country],index.sources[source]);
    assert.equal(x.date??"",day);
    assert.ok(x.text&&x.title);
  });
});

test("Edition summaries, calendar history, sources and briefing targets are complete",{skip:index.version!==2},()=>{
  const dates=part<Entry[][]>("dates");
  assert.ok(dates.every(g=>g.length>0&&g.every(x=>x.kind==="events")));
  const keys=dates.flat().map(e=>e.issue+"/"+e.ref);
  assert.equal(keys.length,new Set(keys).size);
  const profiles=part<Profile[]>("sources");
  const selections=part<Selections>("insight");
  for(const c of selections.companions??[]){
    assert.deepEqual(Object.keys(c).sort(),["introduction","issue","sections"]);
    assert.ok(c.introduction&&c.sections.length);
    for(const pick of c.sections.flatMap(s=>s.entries))
      assert.ok(selections.entries.some(e=>e.issue===c.issue&&e.ref===pick.ref));
  }
  if(index.files.curated){
    const {entries}=part<DateCollection>("curated");
    assert.equal(Object.keys(entries).length,dates.length);
    const targets=new Set(index.rows.map(([i,r])=>index.editions[i].issue+"/u"+r));
    for(const versions of dates){
      const e=versions.at(-1)!;
      const row=entries[e.issue+"/"+e.ref];
      assert.ok(row.status&&row.category);
      for(const key of row.updates??[])assert.ok(targets.has(key));
      if(row.status==="Published")assert.ok(row.date&&(row.url||row.updates?.length));
    }
  }
  assert.equal(new Set(index.editions.map(d=>d.issue)).size,index.editions.length);
  for(const d of index.editions){
    const rows=part<Entry[]>("summary-"+d.issue);
    assert.ok(rows.every(r=>r.issue===d.issue&&r.kind==="summary"));
    assert.equal(rows.filter(r=>r.ref==="overview").length,1);
    assert.ok(profiles.some(p=>p.issue===d.issue));
    const brief=selections.briefings.find(b=>b.issue===d.issue);
    assert.ok(brief?.introduction);
    for(const pick of [...brief.dates,...brief.updates]){
      const item=selections.entries.find(r=>r.issue===d.issue&&r.ref===pick.ref);
      assert.ok(item?.title&&pick.reason);
      if(item.kind==="events")assert.ok(keys.includes(d.issue+"/"+item.ref));
      else assert.ok(index.rows.some(([n,r])=>index.editions[n].issue===d.issue&&"u"+r===item.ref));
    }
  }
});

test("The compressed globe is byte-identical to the offline geometry",()=>{
  assert.deepEqual(gunzipSync(readFileSync(root+"land.bin")),readFileSync(root+"country-boundaries.json"));
});
