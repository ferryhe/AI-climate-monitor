import {execFileSync} from "node:child_process";
import {readFileSync, mkdirSync, existsSync, writeFileSync} from "node:fs";
import {join, resolve} from "node:path";
import {monthKey} from "../../contracts/index.ts";
import {updates} from "../updates/index.ts";
import {summary} from "../summary/index.ts";
import {events} from "../events/index.ts";
import {compact,type Draft} from "./model.ts";
import {digest,local,save} from "../workspace.ts";

export function extract(text: string, annotations: string, month: string, sha256: string): Draft {
  monthKey(month);
  const restricted = /INTERNALUSEONLY|NOTFOREXTERNAL|CONFIDENTIAL|COMMITTEEUSEONLY|DISTRIBUTEDTOVOLUNTEERS/.test(compact(text));
  const pages = text.replace(/\f\s*$/,"").split("\f").map((raw,i)=>({
    page:i+1, lines:raw.split(/\r?\n/).filter(l=>l.trim() && !/NOTFOREXTERNAL|SEEDISCLAIMERONCOVER/.test(compact(l)))
  }));
  const pageLinks: Draft["pageLinks"]={};
  for (const line of annotations.split(/\r?\n/)) {
    const match=/^\s*(\d+)\s+\S+\s+(https?:\/\/\S+)/.exec(line);
    if (!match) continue;
    const links=pageLinks[Number(match[1])] ??= [];
    if (!links.includes(match[2])) links.push(match[2]);
  }
  const candidates=[updates,summary,events].flatMap(parse=>parse(pages));
  if (!candidates.length) throw Error("Unrecognized PDF layout. Review the extracted text or supply a structured JSON edition.");
  return {month,sha256,restricted,pages:pages.length,candidates,pageLinks};
}
export function convert(file: string, month: string) {
  monthKey(month);
  const pdf=resolve(file);
  const bytes=readFileSync(pdf);
  if (!bytes.subarray(0,5).equals(Buffer.from("%PDF-"))) throw Error("Expected a PDF");
  const sha=digest(bytes);
  const dir=join(local,"review",month,sha);
  mkdirSync(dir,{recursive:true});
  const run=(command:string,args:string[]) => execFileSync(command,args,{encoding:"utf8",maxBuffer:64*1024*1024,timeout:120000});
  const text=run("pdftotext",["-layout","-enc","UTF-8",pdf,"-"]);
  const annotations=run("pdfinfo",["-url",pdf]);
  if (digest(readFileSync(pdf))!==sha) throw Error("PDF changed during conversion");
  const evidence=join(dir,"pages.txt");
  if (!existsSync(evidence)) writeFileSync(evidence,text,{flag:"wx"});
  const draft=extract(text,annotations,month,sha);
  const path=join(dir,"draft-"+digest(JSON.stringify(draft)).slice(0,12)+".json");
  if (!existsSync(path)) save(path,draft);
  console.log(path);
  console.log({restricted:draft.restricted,pages:draft.pages,
    ...Object.fromEntries(["updates","summary","events"].map(k=>[k,draft.candidates.filter(r=>r.kind===k).length])),
    uncertainDates:draft.candidates.filter(r=>r.kind==="events" && !r.date).length});
  return draft;
}
