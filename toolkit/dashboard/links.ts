import {existsSync} from "node:fs";
import {join} from "node:path";
import {read} from "../workspace.ts";
import type {loadBatch} from "./data.ts";

export type Original={url:string;via:string;printed?:string[]};
function valid(value:string) {
  if(!/^https?:\/\//i.test(value)||!URL.canParse(value))return false;
  const u=new URL(value);
  return !!u.hostname&&!u.username&&!u.password;
}
export function originals({folder,drafts,data:{issues,events}}:ReturnType<typeof loadBatch>) {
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
  return links;
}
