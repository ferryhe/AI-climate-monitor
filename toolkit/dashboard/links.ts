import {existsSync} from "node:fs";
import {join} from "node:path";
import {read} from "../workspace.ts";
import type {loadBatch} from "./data.ts";
import type {Entry} from "../../contracts/archive.ts";
import {evidenceUrls} from "../../web/shared/disclosures.ts";

export type Original={url:string;via:string;printed?:string[]};
function valid(value:string) {
  if(!/^https?:\/\//i.test(value)||!URL.canParse(value))return false;
  const u=new URL(value);
  return !!u.hostname&&!u.username&&!u.password;
}
export function linkOriginals({folder,drafts,data:{issues,events}}:ReturnType<typeof loadBatch>) {
  const links:Record<string,Original>={};
  const key=(i:{issue:string;ref:string})=>i.issue+"/"+i.ref;
  const records=new Map(issues.flatMap(d=>d.items.map(i=>[key(i),i] as const)));
  for(const draft of drafts)for(const i of draft.candidates){
    if(i.kind==="summary")continue;
    const url=i.urls.find(valid);
    if(url)links[draft.sha256+"/"+i.ref]={url,via:"Original source"};
    else if("printedAddresses" in i){
      const printed=i.printedAddresses.map(x=>/^https?:\/\//i.test(x)?x:"https://"+x).filter(valid);
      if(printed.length)links[draft.sha256+"/"+i.ref]={url:printed[0],via:"Printed address",printed};
    }
  }
  // Explicit cross-references stay private and must resolve to cited items.
  const path=join(folder,"originals.json");
  if(existsSync(path))for(const [id,target] of Object.entries(read(path) as Record<string,string>)){
    const source=records.get(target);
    if(links[id]||records.get(id)?.kind!=="events"||source?.kind!=="updates"||!links[target])
      throw Error("Invalid calendar reference: "+id);
    const report=issues.find(d=>d.issue===source.issue)!;
    links[id]={url:links[target]!.url,via:"Related source · "+report.label+" · "+source.ref};
  }
  for(const {versions} of events) {
    const ref=versions.toReversed().find(i=>links[key(i)]);
    if(!ref)continue;
    for(const i of versions)links[key(i)]??={url:links[key(ref)]!.url,
      via:"Same event · "+issues.find(d=>d.issue===ref.issue)!.label};
  }
  const summaryPath=join(folder,"summary-links.json");
  if(existsSync(summaryPath))attachSummaryLinks(records,links,read(summaryPath));
  return links;
}

export function attachSummaryLinks(records:Map<string,Entry>,originals:Record<string,Original>,review:unknown){
  if(!review||typeof review!=="object"||Array.isArray(review))throw Error("Expected summary link selections");
  for(const [key,parts] of Object.entries(review)){
    const row=records.get(key);
    if(row?.kind!=="summary"||!(row.number||/time-sensitive items/i.test(row.title))||!Array.isArray(parts)||!parts.length)
      throw Error("Invalid summary selection: "+key);
    let previous=-1;
    row.summaryLinks=parts.map(({start,refs})=>{
      const offset=typeof start==="string"&&start.trim()?row.text.indexOf(start):-1;
      if(offset<=previous||(previous===-1&&offset!==0)||row.text.lastIndexOf(start)!==offset||!Array.isArray(refs))
        throw Error("Check summary text boundaries: "+key);
      previous=offset;
      const sources=new Map<string,{title:string;url:string;related?:boolean}>();
      for(const ref of refs){
        if(typeof ref!=="string")throw Error("Invalid summary reference: "+key);
        const id=ref.includes("/")?ref:row.issue+"/"+ref,item=records.get(id),original=originals[id];
        if(!item||item.kind==="summary"||!original)
          throw Error("Missing summary source: "+id);
        const urls=evidenceUrls(item.urls.length?item.urls:[original.url]);
        const related=item.issue!==row.issue||(!row.number&&item.kind==="updates")||original.via.startsWith("Related source");
        for(const url of urls)if(!sources.has(url))sources.set(url,{url,title:item.title,related:related||undefined});
      }
      return {start:offset,links:[...sources.values()]};
    });
  }
}
