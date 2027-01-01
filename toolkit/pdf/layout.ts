import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {existsSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import {checkout,digest} from "../workspace.ts";

export type Word={x:number;y:number;w:number;h:number;t:string};
export type Line=Word & {p:number;id:number;words:Word[];links:number[]};
type Link={page:number;x:number;y:number;right:number;bottom:number;url?:string;pageTarget?:number};
export type Layout={raw:string;sha256:string;pages:number;lines:Line[];annotations:Link[]};
export const compact=(s:string)=>s.toUpperCase().replace(/\s+/g,"");
export const join=(lines:Line[])=>lines.map(l=>l.t).join(" ").trim();
export const span=(lines:Line[])=>({
  page:lines[0].p,endPage:lines[lines.length-1].p,
  lineIds:lines.map(r=>r.id),
  linkIds:lines.flatMap(r=>r.links),
});
export function urls(lines:Line[],doc:Layout) {
  return [...new Set(lines.flatMap(l=>l.links.map(i=>doc.annotations[i].url)).filter((u):u is string=>!!u))];
}
export const content=(l:Line)=>!(l.y>804 || (l.y<38 && compact(l.t).includes("INTERNAL")));
export function columns(lines:Line[],starts:number[]) {
  const out=starts.map(() => [] as string[]);
  for(const line of lines) for (const w of line.words) {
    const index=starts.findLastIndex(x=>w.x>=x-1.2);
    out[Math.max(0,index)].push(w.t);
  }
  return out.map(cell=>cell.join(" ").trim());
}
export function layout(input:string):Layout {
  const pdf=resolve(input);
  const sha256=digest(readFileSync(pdf));
  const run=(cmd:string,args:string[])=>execFileSync(cmd,args,{
    encoding:"utf8",windowsHide:true,maxBuffer:128*1024*1024,timeout:150000
  });
  const raw=run("pdftotext",["-layout","-enc","UTF-8",pdf,"-"]);
  const tsv=run("pdftotext",["-tsv","-enc","UTF-8",pdf,"-"]);
  const windows=process.platform==="win32";
  const venv=resolve(checkout,".venv",windows?"Scripts/python.exe":"bin/python");
  const python=process.env.CLIMATE_PYTHON || (existsSync(venv)?venv:windows?"python":"python3");
  const annotations:Link[]=JSON.parse(run(python,
    [fileURLToPath(new URL("annotations.py",import.meta.url)),pdf]));
  const rawLinks=run("pdfinfo",["-url",pdf]).split(/\r?\n/).filter(l=>/^\s*\d+\s+Annotation\s+/.test(l));
  if(rawLinks.length!==annotations.filter(a=>a.url).length) throw Error("Annotation counts disagree between pypdf and Poppler");
  const lines:Line[]=[];
  let pages=0;
  for(const row of tsv.split(/\r?\n/)) {
    const v=row.split("\t");
    if(v[0]==="1") pages++;
    if(v[0]==="4" || v[0]==="5") {
      const pos={x:Number(v[6]),y:Number(v[7]),w:Number(v[8]),h:Number(v[9])};
      if(v[0]==="4") lines.push({...pos,p:Number(v[1]),id:0,words:[],t:"",links:[]});
      else lines.at(-1)!.words.push({...pos,t:v.slice(11).join("\t")});
    }
  }
  if(!pages || raw.replace(/\f\s*$/,"").split("\f").length!==pages) throw Error("Page count mismatch");
  lines.sort((a,b)=>a.p-b.p || a.y-b.y || a.x-b.x);
  lines.forEach((line,i)=>{
    line.id=i;
    line.t=line.words.map(w=>w.t).join(" ");
  });
  const byPage=new Map<number,Line[]>();
  for(const l of lines) {if(!byPage.has(l.p))byPage.set(l.p,[]);byPage.get(l.p)!.push(l);}
  if(byPage.size!==pages) throw Error("A page has no text layer. Check for an image-only or blank page.");
  for(const [id,a] of annotations.entries()) {
    // PDF annotation rectangles can overlap multiple lines. Retain all original rectangles,
    // and attach a single anchor using the greatest vertical and horizontal overlap.
    let best:Line|undefined;
    let score=0;
    for(const line of byPage.get(a.page) ?? []) {
      const width=Math.min(a.right,line.x+line.w)-Math.max(a.x,line.x);
      const height=Math.min(a.bottom,line.y+line.h)-Math.max(a.y,line.y);
      if(width<=0 || height<=0) continue;
      const value=width*height;
      if(value>score) {best=line;score=value;}
    }
    best?.links.push(id);
  }
  if(digest(readFileSync(pdf))!==sha256) throw Error("PDF changed during conversion");
  return {raw,sha256,pages,lines,annotations};
}
