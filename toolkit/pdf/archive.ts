import {existsSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {basename,dirname,join,resolve} from "node:path";
import {monthKey} from "../../contracts/index.ts";
import {digest,format,local,read,within} from "../workspace.ts";
import {layout} from "./layout.ts";
import {report} from "./report.ts";
import {catalogue,href,reader,type Entry} from "./reader.ts";

function keep(path:string,text:string) {
  if(!existsSync(path)) writeFileSync(path,text,{flag:"wx"});
  if(readFileSync(path,"utf8")!==text) throw Error("Evidence file conflict: "+path);
}

type Expected={sha256?:string;size?:number;edition?:string;counts?:Record<string,number>};
export function convert(file:string,month:string,expected?:Expected) {
  monthKey(month);
  file=resolve(file);
  const bytes=readFileSync(file);
  if(!bytes.subarray(0,5).equals(Buffer.from("%PDF-"))) throw Error("Expected a PDF");
  if((expected?.size!==undefined && bytes.length!==expected.size) ||
    (expected?.sha256!==undefined && digest(bytes)!==expected.sha256)) throw Error("PDF fingerprint mismatch");
  const doc=layout(file);
  if(doc.sha256!==digest(bytes)) throw Error("PDF changed before parsing");
  const r=report(doc,month);
  const {common,updates,events,sourceData,supplemental,summary,validation}=r;
  if(expected?.edition && expected.edition!==common.edition) throw Error("Unexpected edition "+common.edition);
  for(const [key,count] of Object.entries(expected?.counts??{})) {
    if(!Object.hasOwn(validation.counts,key) || validation.counts[key as keyof typeof validation.counts]!==count)
      throw Error("Independent check failed for "+key+". Expected "+count);
  }
  const root=join(local,"review",month,doc.sha256);
  const files:Record<string,string>={
    "pages.txt":doc.raw,
    "evidence.json":JSON.stringify(r.evidence),
    "sources.json":format({...common,...sourceData}),
    "updates.json":format({...common,context:r.draft.updateContext,updates,supplemental}),
    "dates.json":format({...common,context:r.draft.calendarContext,events,
      additionalMentions:supplemental.filter(s=>/UPCOMING|CONSULTATION/i.test(s.heading))}),
    "executive-summary.json":format({...common,summary}),
    "draft.json":format(r.draft),
    "validation.json":format(validation),
    "review.html":reader(r,href(join(root,"revision"),file))
  };
  const hashes=Object.fromEntries(Object.entries(files).map(([name,text])=>[name,digest(text)]));
  const dir=join(root,digest(format(hashes)).slice(0,16));
  mkdirSync(dir,{recursive:true});
  for(const [name,text] of Object.entries(files)) keep(join(dir,name),text);
  keep(join(dir,"checksums.json"),format(hashes));
  console.log(common.edition,validation.counts,join(dir,"draft.json"));
  return {dir,file,validation};
}

// Only a completed, duplicate-free manifest gets a new index. Individual
// conversions remain usable when a later document fails validation.
export function archive(input:string) {
  const base=dirname(resolve(input));
  if(!within(join(local,"review"),base)) throw Error("Keep the manifest under the private review folder");
  const list=read(input);
  if(!Array.isArray(list) || !list.length) throw Error("Expected an array of reports");
  const entries:Entry[]=[];
  const seen=new Set<string>();
  for(const m of list) {
    if(!m || typeof m.filename!=="string" || basename(m.filename)!==m.filename ||
      !/^[^\\/:]+\.pdf$/i.test(m.filename) || typeof m.month!=="string") throw Error("Invalid report manifest entry");
    console.log("Processing",m.filename);
    const item=convert(join(local,"inbox",m.filename),m.month,m);
    if(seen.has(item.validation.sha256)) throw Error("Duplicate PDF "+m.filename);
    seen.add(item.validation.sha256);
    entries.push({...item,note:m.note});
  }
  const html=catalogue(base,entries);
  const index=join(base,"archive-"+digest(html).slice(0,12)+".html");
  const results=entries.map(({file,dir,validation},i)=>({
    original:basename(file),draft:join(dir,"draft.json"),received:list[i].received,
    ...validation
  }));
  const manifest=join(base,"batch-"+digest(format(results)).slice(0,12)+".json");
  keep(manifest,format({results}));
  console.log("Private intake manifest",manifest);
  keep(index,html);
  return index;
}
