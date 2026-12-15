import {existsSync,mkdirSync,mkdtempSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
import {local,digest,read} from "../workspace.ts";
import {loadBatch} from "../dashboard/data.ts";
import {linkOriginals} from "../dashboard/links.ts";
import {readHighlights} from "../insight/highlights.ts";
import {companions} from "../insight/companion.ts";
import {curatedDates} from "../events/curated.ts";
import type {ArchiveIndex,DateCollection,Entry,Profile,Selections} from "../../contracts/archive.ts";

const size=15;
type Batch=ReturnType<typeof loadBatch>;

// Explicitly project the display fields. The local page, original PDFs,
// file paths, document hashes and extraction metadata are never copied.
function project(batch:Batch) {
  const {issues,events}=batch.data;
  const links=linkOriginals(batch);
  const editions=issues.map(d=>({issue:d.month+"-"+d.edition,month:d.month,label:d.label}));
  const ids=new Map(issues.map((d,i)=>[d.issue,editions[i].issue]));
  if(new Set(ids.values()).size!==ids.size||editions.some(d=>!/^20\d\d-\d\d-[a-z0-9-]+$/.test(d.issue)))
    throw Error("Expected unique edition keys");
  const sourceUrl=(url:string)=>{
    const u=new URL(url);
    if(!/^https?:$/.test(u.protocol)||u.username||u.password||/^(localhost|127\.|mail\.google\.com)/.test(u.hostname))throw Error("Unsafe source link");
    return url;
  };
  const entry=(x:Entry):Entry=>{
    const link=links[x.issue+"/"+x.ref];
    const urls=link?.printed??(x.urls.length?x.urls:link?[link.url]:[]);
    return {issue:ids.get(x.issue)!,ref:x.ref,kind:x.kind,title:x.title,text:x.text,host:x.host,
      source:x.source,country:x.country,dateLabel:x.dateLabel,date:x.date,endDate:x.endDate,
      category:x.category,number:x.number,urls:[...new Set(urls.map(sourceUrl))],via:link?.via==="Original source"?undefined:link?.via,
      summaryLinks:x.summaryLinks?.map(({start,links})=>({start,links:links.map(({title,url,related})=>({title,url:sourceUrl(url),related}))})),
      metrics:x.metrics.map(({value,label})=>({value,label})),page:x.page,endPage:x.endPage,labels:x.labels||undefined};
  };
  const updates=issues.toReversed().flatMap(d=>d.items.filter(x=>x.kind==="updates").map(entry))
    .sort((a,b)=>(b.date??b.issue.slice(0,7)).localeCompare(a.date??a.issue.slice(0,7)));
  const profiles:Profile[]=issues.flatMap(d=>d.sources.map(s=>({issue:ids.get(d.issue)!,ref:s.ref,
    original:s.original,page:s.page,name:s.name,country:s.country,text:s.text})));
  const index:ArchiveIndex={version:2,editions,sources:[],rows:[],first:updates.slice(0,size),files:{}};
  const parts=new Map<string,string>();
  const add=(name:string,content:unknown)=>parts.set(name,JSON.stringify(content));
  const names=new Map<string,number>();
  const searches=editions.map(()=>[] as [number,string][]);
  updates.forEach((x,i)=>{
    const org=x.source+"|"+x.country;
    if(!names.has(org))names.set(org,index.sources.push([x.source,x.country])-1);
    const d=editions.findIndex(y=>x.issue===y.issue);
    if(!/^u[1-9]\d*$/.test(x.ref)||d<0)throw Error("Invalid update key");
    index.rows.push([d,Number(x.ref.slice(1)),names.get(org)!,x.date??""]);
    searches[d].push([i,[x.title,x.text,x.host,x.labels,x.dateLabel,...x.urls].join(" ").toLowerCase()]);
  });
  for(let i=size;i<updates.length;i+=size)add("page-"+i/size,updates.slice(i,i+size));
  for(const [n,d] of issues.entries()){
    const id=editions[n].issue;
    add("search-"+id,searches[n]);
    add("summary-"+id,d.items.filter(x=>x.kind==="summary").map(entry));
  }
  add("dates",events.map(g=>g.versions.map(entry)));
  if(existsSync(join(batch.folder,"date-review.json"))){
    const {curated}=curatedDates(batch);
    const publicKey=(key:string)=>{
      const [issue,ref]=key.split("/");
      if(!ids.has(issue))throw Error("Unknown date source");
      return ids.get(issue)+"/"+ref;
    };
    const display:DateCollection={asOf:curated.asOf,entries:{}};
    for(const [key,row] of Object.entries(curated.entries)){
      const {status,category,title,note,dateLabel,date,endDate,until,updates}=row;
      const url=row.url??(status==="Published"&&updates?.length?links[updates[0]]?.url:undefined);
      display.entries[publicKey(key)]={status,category,title,note,dateLabel,date,endDate,until,
        updates:updates?.map(publicKey),url:url&&sourceUrl(url)};
    }
    add("curated",display);
  }
  add("sources",profiles);
  const briefs=readHighlights(batch.folder,batch.data);
  const selections:Selections={briefings:[],entries:[]};
  const summaries=companions(batch);
  if(summaries.some(c=>!briefs.some(b=>b.issue===c.issue)))throw Error("Missing briefing for imported summary");
  if(summaries.length)selections.companions=summaries.map(({issue,introduction,sections})=>({
    issue:ids.get(issue)!,introduction,sections
  }));
  for(const b of briefs){
    selections.briefings.push({issue:ids.get(b.issue)!,dates:b.dates,updates:b.updates,introduction:b.introduction});
    const d=issues.find(d=>d.issue===b.issue)!;
    const extra=summaries.find(s=>s.issue===b.issue)?.sections.flatMap(s=>s.entries)??[];
    for(const ref of new Set([...b.updates,...b.dates,...extra].map(p=>p.ref))){
      const x=entry(d.items.find(x=>x.ref===ref)!);
      selections.entries.push({...x,text:""});
    }
  }
  add("insight",selections);
  const contents=[JSON.stringify(index),...parts.values()].join("\n");
  if([...ids.keys()].some(key=>contents.includes(key))||/local-information|[A-Z]:\\\\|@gmail\.com|file:\/\/|Report-Archive\.html|IAA_CSC_Climate_Report|internal working document/i.test(contents))
    throw Error("Private workspace material in display fields");
  const revision=digest(contents);
  return {index,parts,revision};
}

// One manual clearance per exact export. A new month, changed text, link,
// calendar grouping or editorial selection invalidates the authorization.
export function publicArchive(folder:string,revision?:string){
  const batch=loadBatch(folder);
  const plan=project(batch);
  const documents=batch.drafts.map(d=>d.sha256);
  const scope={revision:plan.revision,documents,content:"public-display-records-only"};
  if(!revision)return scope;
  const approval=read(join(batch.folder,"public-display-approval.json")) as typeof scope;
  if(revision!==plan.revision||approval.revision!==revision||approval.content!==scope.content||
      JSON.stringify(approval.documents)!==JSON.stringify(documents))throw Error("Missing or outdated public display approval");
  const dir=mkdtempSync(join(local,"export","display-"));
  mkdirSync(join(dir,"archive"));
  for(const [name,text] of plan.parts){
    const path=name+"-"+digest(text).slice(0,12)+".bin";
    plan.index.files[name]=path;
    writeFileSync(join(dir,"archive",path),gzipSync(text,{level:9}),{flag:"wx"});
  }
  writeFileSync(join(dir,"catalog.json"),JSON.stringify(plan.index)+"\n",{flag:"wx"});
  return {dir,editions:documents.length,updates:plan.index.rows.length,revision};
}
