import {readFileSync,realpathSync} from "node:fs";
import {join,basename,dirname} from "node:path";
import {digest,read,within,local,workspace} from "../workspace.ts";
import {href} from "../pdf/reader.ts";
import type {Report} from "../pdf/report.ts";
import {deduplicate,type Decision} from "../events/deduplicate.ts";

type Location={name:string;country:string};
type Settings={audit?:string;locations:Record<string,Location>;reviewed:Decision[]};
type Audit={results:{draft:string;original:string;received?:string;sha256:string;edition:string;month:string}[]};
type Imported=Report["draft"];
export function loadBatch(folder:string) {
  folder=realpathSync(folder);
  const root=realpathSync(join(local,"review"));
  if(!within(root,folder)) throw Error("Expected a private review directory");
  const config=read(join(folder,"dashboard.json")) as Settings;
  const audit=read(join(folder,basename(config.audit??"conversion-audit.json"))) as Audit;
  const locate=(label:string):Location=>{
    const loc=Object.hasOwn(config.locations,label)?config.locations[label]:undefined;
    if(loc && (!loc.name || !/^[A-Z]{2}$/.test(loc.country)))throw Error("Invalid source assignment");
    return loc??{name:label,country:"ZZ"};
  };
  if(!audit.results.length) throw Error("Empty batch");
  const drafts:Imported[]=[];
  const ordered=[...audit.results];
  if(ordered.every(r=>r.received)) ordered.sort((a,b)=>Date.parse(a.received!)-Date.parse(b.received!));
  const issues=ordered.map(row=>{
    const file=realpathSync(row.draft);
    const pdf=realpathSync(join(local,"inbox",basename(row.original)));
    if(!within(root,file) || !within(realpathSync(join(local,"inbox")),pdf) || basename(file)!=="draft.json")
      throw Error("Unexpected evidence location");
    const expected=read(join(dirname(file),"checksums.json")) as Record<string,string>;
    const bytes=readFileSync(file);
    if(digest(bytes)!==expected["draft.json"] || digest(readFileSync(pdf))!==row.sha256)
      throw Error("Report or draft hash mismatch");
    const draft=JSON.parse(bytes.toString("utf8")) as Imported;
    if(draft.sha256!==row.sha256 || !draft.restricted || draft.month!==row.month || draft.edition!==row.edition ||
      drafts.some(d=>d.sha256===row.sha256)) throw Error("Inconsistent or repeated report");
    drafts.push(draft);
    const issue=draft.sha256;
    const items=draft.candidates.map(x=>{
      const host="publisherHint" in x ? x.publisherHint : "Executive Summary";
      const {name:source,country}=locate(host);
      return {issue,ref:x.ref,page:x.page,endPage:x.endPage,title:x.title,text:x.text,source,country,host,
        kind:x.kind,urls:x.urls,number:"number" in x?x.number:undefined,
        category:"category" in x?x.category??"":"",dateLabel:"dateLabel" in x?x.dateLabel:"",
        date:"date" in x?x.date:undefined,endDate:"endDate" in x?x.endDate:undefined,
        metrics:"metrics" in x?x.metrics:[],citation:"citation" in x?x.citation:"",labels:"labels" in x?x.labels:""};
    });
    const sources=[...draft.sources.publishers,...draft.sources.coverage].map(s=>({
      ...locate(s.name),issue,ref:s.ref,page:s.page,original:s.name,
      text:"basis" in s?s.status+" · "+s.basis:s.context
    }));
    return {issue,month:draft.month,label:draft.edition==="monthly"?"Inaugural report":"Edition "+draft.edition,
      edition:draft.edition,pdf:href(workspace,pdf),review:href(workspace,join(dirname(file),"review.html")),
      items,sources};
  });
  const events=deduplicate(issues.flatMap(d=>d.items.filter(x=>x.kind==="events")),config.reviewed);
  return {folder,drafts,data:{issues,events}};
}
export type Dashboard=ReturnType<typeof loadBatch>["data"];
