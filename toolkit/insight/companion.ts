import {existsSync,realpathSync,statSync} from "node:fs";
import {basename,join} from "node:path";
import type {Companion,Entry} from "../../contracts/archive.ts";
import {loadBatch} from "../dashboard/data.ts";
import {columns,compact,content,join as words,layout,urls,type Layout} from "../pdf/layout.ts";
import {href} from "../pdf/reader.ts";
import {intervals} from "../pdf/sections.ts";
import {digest,format,local,read,save,within,workspace} from "../workspace.ts";

const headings=["In brief","Key events of the period","Approaching — next 14 days",
  "Upcoming — 15 days to 3 months","Beyond 3 months — watch list","What needs a decision"];

export function parseCompanion(doc:Layout,edition:string,filename:string,items:Entry[]) {
  const lines=doc.lines.filter(content);
  const cuts=headings.map(h=>lines.findIndex(l=>compact(l.t)===compact(h)));
  const notice=lines.findIndex(l=>l.t.startsWith("Artificial Intelligence Disclaimer"));
  if(doc.pages!==2||cuts.some((v,i)=>v<1||v<=(cuts[i-1]??0))||notice<=cuts[5]||
    !compact(words(lines.slice(0,cuts[0]))).endsWith("FULLREPORT:"+compact(filename))||
    !lines.some(l=>l.t.startsWith("Edition "+edition+" · Reporting period ")))
    throw Error("Check companion layout, edition and full report filename");
  const part=(n:number)=>lines.slice(cuts[n]+1,cuts[n+1]??notice);
  const introduction=words(part(0));
  const keys=part(1);
  const starts=keys.flatMap((l,i)=>/^\d+\. /.test(l.t)?[i]:[]);
  if(!introduction||starts[0]!==0)throw Error("Missing introduction or key events");
  const updates=intervals(keys,starts).map((group,i)=>{
    const links=urls(group,doc);
    const matches=items.filter(x=>x.kind==="updates"&&x.urls.some(url=>links.includes(url)));
    const text=words(group).replace(/- ([a-z])/g,"-$1");
    if(matches.length!==1||!text.startsWith((i+1)+". ")||!text.includes(matches[0].title))
      throw Error("Check companion key event "+(i+1));
    return {ref:matches[0].ref,reason:text.slice(text.indexOf(matches[0].title)+matches[0].title.length).replace(/^ — /,"")};
  });
  // Poppler sometimes emits the small category badge after the event. The layout text keeps reading order.
  const raw=doc.raw.split("\f").filter(p=>p.trim()).flatMap(p=>p.trim().split(/\r?\n/).slice(1,-1));
  const dates=items.filter(x=>x.kind==="events");
  const labels=dates.map(x=>({x,label:compact(x.dateLabel+x.category+x.title+"—"+x.host)}));
  const seen=new Set<string>();
  let omitted=0;
  const windows=[2,3,4].map(n=>{
    const start=raw.findIndex(l=>compact(l)===compact(headings[n]));
    const end=raw.findIndex(l=>compact(l)===compact(headings[n+1]));
    if(start<0||end<=start)throw Error("Missing companion date window");
    const block=raw.slice(start+1,end).map(l=>l.trim()).filter(Boolean);
    const extra=block.at(-1)?.match(/^Plus (\d+) further carried items in the full report's Key Dates\.$/);
    if(extra){omitted+=Number(extra[1]);block.pop();}
    let remaining=compact(block.join(" ").replace(/· carried from Ed\. (\d+[a-z]?)\b/gi,"· carried from Ed. $1|"));
    const entries=[];
    while(remaining){
      const matches=labels.filter(row=>remaining.startsWith(row.label));
      if(matches.length!==1||seen.has(matches[0].x.ref))throw Error("Unmatched or repeated companion date in "+headings[n]);
      const {x,label}=matches[0];
      seen.add(x.ref);
      remaining=remaining.slice(label.length);
      const carry=remaining.match(/^·CARRIEDFROMED\.(\d+[A-Z]?)\|/);
      if(carry)remaining=remaining.slice(carry[0].length);
      entries.push({ref:x.ref,reason:x.host+(carry?" · carried from Ed. "+carry[1].toLowerCase():"")});
    }
    if(!entries.length)throw Error("Empty companion date window");
    return {title:headings[n],entries,note:extra?.[0]};
  });
  if(seen.size+omitted!==dates.length)throw Error("Companion date totals disagree with report");
  const table=part(5),fields=table.slice(0,4).map(l=>l.x),body=table.slice(4);
  const rows=body.flatMap((l,i)=>Math.abs(l.x-fields[0])<1?[i]:[]);
  if(compact(words(table.slice(0,4)))!=="CLOSESITEMHOSTDECISIONFORTHECSC"||rows[0]!==0)
    throw Error("Check companion decision table");
  const decisions=intervals(body,rows).map(group=>{
    const cells=columns(group,fields);
    const links=urls(group,doc);
    const matches=dates.filter(x=>seen.has(x.ref)&&x.dateLabel.startsWith(cells[0])&&
      (links.length?x.urls.some(url=>links.includes(url)):cells[2].startsWith(x.source)));
    if(cells.some(s=>!s)||matches.length!==1)
      throw Error("Incomplete or unmatched companion decision");
    return {ref:matches[0].ref,cells};
  });
  return {introduction,sections:[{title:headings[1],entries:updates},...windows],decisions,notice:words(lines.slice(notice))};
}

type Selection={filename:string;sha256:string;companion?:{filename:string;sha256:string;size:number}};
export function companions(batch:ReturnType<typeof loadBatch>) {
  const manifest=join(batch.folder,"selection.json");
  if(!existsSync(manifest))return [];
  const result:Required<Companion>[]=[];
  for(const {filename,sha256,companion:c} of read(manifest) as Selection[]){
    if(!c)continue;
    const report=batch.data.issues.find(i=>i.issue===sha256);
    const inbox=realpathSync(join(local,"inbox"));
    const file=realpathSync(join(inbox,basename(c.filename)));
    if(!report||href(workspace,join(inbox,basename(filename)))!==report.pdf||result.some(x=>x.issue===sha256)||
       !within(inbox,file)||basename(file)!==c.filename||statSync(file).size!==c.size)
      throw Error("Invalid companion or report selection");
    const doc=layout(file);
    if(doc.sha256!==c.sha256)throw Error("Companion fingerprint mismatch");
    const parsed=parseCompanion(doc,report.edition,filename,report.items);
    result.push({issue:sha256,pdf:href(workspace,file),...parsed});
  }
  return result;
}

export function importInsight(folder:string){
  const batch=loadBatch(folder),records=companions(batch);
  if(!records.length)throw Error("No companion PDF in selection.json");
  const output=join(batch.folder,"imported-insight-"+digest(format(records)).slice(0,16)+".json");
  if(!existsSync(output))save(output,records);
  if(format(read(output))!==format(records))throw Error("Imported insight file changed");
  return {output,counts:records.map(r=>[...r.sections.map(s=>s.entries.length),r.decisions.length])};
}
