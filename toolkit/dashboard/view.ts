import type {Dashboard} from "./data.ts";
import type {mountGlobe,parseCountries} from "../../web/globe/engine.ts";

// Runs in the generated offline page. Only the map renderer and local report
// records are passed in. No requests or browser storage are required.
export function showArchive(data:Dashboard,map:typeof mountGlobe,boundaries:ReturnType<typeof parseCountries>) {
  const titles={updates:"Updates",summary:"Executive Summary",dates:"Dates",insight:"AI Insight",sources:"Sources"};
  type View=keyof typeof titles;
  type Item=Dashboard["issues"][number]["items"][number];
  type Row={entry:Item;versions:Item[]};
  const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
  const make=<K extends keyof HTMLElementTagNameMap>(tag:K,text="",cls="")=>{
    const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;
  };
  const button=(label:string,click:()=>void,active=false)=>{
    const b=make("button",label);b.onclick=click;b.setAttribute("aria-pressed",String(active));return b;
  };
  const a=(text:string,href:string)=>{
    const link=make("a",text);link.href=href;return link;
  };
  const names=new Intl.DisplayNames("en",{type:"region"});
  const country=(id:string)=>id==="ZZ"?"Global / Unclassified":names.of(id)??id;
  const month=(s:string)=>new Date(s+"-01").toLocaleDateString("en-GB",{month:"long",year:"numeric",timeZone:"UTC"});
  const issues=data.issues.toReversed();
  const byId=new Map(issues.map(d=>[d.issue,d]));
  const issue=$<HTMLSelectElement>("month"),source=$<HTMLSelectElement>("source");
  const region=$<HTMLSelectElement>("country"),q=$<HTMLInputElement>("query");
  const report=(entry:Item)=>byId.get(entry.issue)!;
  const original=(entry:Item)=>a(report(entry).label+" · p. "+entry.page+
    (entry.endPage!==entry.page?"–"+entry.endPage:""),report(entry).pdf+"#page="+entry.page);
  issue.add(new Option("All reports",""));
  for(const d of issues)issue.add(new Option(d.label+" · "+month(d.month),d.issue));
  let view:View="updates",page=1;
  let rows:Row[]=[];
  const nav=document.querySelector("nav")!;
  for(const [key,title] of Object.entries(titles))nav.append(a(title,"#"+key));
  function select(code:string){
    if(![...region.options].some(o=>o.value===code))return;
    region.value=code===region.value?"":code;globe.focus(region.value,"");filter();
  }
  const globe=map(document.querySelector<SVGSVGElement>("#globe")!,boundaries,country,select);
  const pick=(name:string)=>{source.value=name===source.value?"":name;filter();};
  function counts(list:Row[],key:"country"|"source") {
    const result=new Map<string,number>();
    for(const {entry} of list) result.set(entry[key],(result.get(entry[key])??0)+1);
    return new Map([...result].sort(([a,x],[b,y])=>y-x||a.localeCompare(b)));
  }
  function showRecord({entry:e,versions}:Row) {
    const article=make("article");
    const left=make("div",e.dateLabel||month(report(e).month),"meta");
    const body=make("div"),right=make("div","","publisher");
    const summary=e.kind==="summary";
    const title=e.number&&summary?e.number+". "+e.title:e.title;
    if(summary){
      if(e.ref==="overview")article.className="overview";
      left.append(make("span",report(e).label));
    } else {
      left.append(make("span",country(e.country)));
      if(e.category)left.append(make("span",e.category,"badge"));
      if(/SUPERSEDED|EXPIRED/.test(e.dateLabel))article.className="withdrawn";
    }
    body.append(make("h3",title));
    if(e.text)body.append(make("p",e.text));
    if(e.metrics.length){
      const facts=make("div","","facts");
      for(const metric of e.metrics){
        const column=make("div");
        column.append(make("strong",metric.value),make("small",metric.label));
        facts.append(column);
      }
      body.append(facts);
    }
    if(view==="sources"){
      const selected=issues.filter(d=>!issue.value || issue.value===d.issue);
      if(selected.some(d=>d.items.some(x=>x.kind==="updates" && x.source===e.source)))
        right.append(button("Browse updates",()=>{pendingSource=e.source;location.hash="updates";}));
      if(data.events.some(g=>issue.value?g.versions.some(x=>x.issue===issue.value && x.source===e.source):g.latest.source===e.source))
        right.append(button("Browse dates",()=>{pendingSource=e.source;location.hash="dates";}));
    } else if(!summary){
      right.append(button(e.source,()=>pick(e.source),source.value===e.source));
      if(e.host!==e.source)right.append(make("small",e.host));
    }
    right.append(original(e));
    if(versions.length>1) {
      const history=make("details");
      history.append(make("summary",versions.length+" reports · view history"));
      for(const v of versions.toReversed()){
        const part=make("div","","version");
        part.append(original(v),make("small",v.dateLabel+" · "+v.host),make("strong",v.title),make("p",v.text));
        history.append(part);
      }
      body.append(history);
    }
    if(e.citation || e.urls.length || e.labels){
      const details=make("details");details.append(make("summary","Source evidence"));
      if(e.labels)details.append(make("small",e.labels));
      if(e.citation)details.append(make("p",e.citation));
      for(const url of e.urls)details.append(make("small",url));
      body.append(details);
    }
    article.append(left,body,right);
    return article;
  }
  function filter(){page=1;draw();}
  function draw(){
    const term=q.value.trim().toLowerCase();
    const matches=rows.filter(row=>(!source.value||row.entry.source===source.value) && (!term||
      (issue.value?[row.entry]:row.versions).some(e=>[e.title,e.text,e.source,e.host,e.citation,e.dateLabel,e.category,
        e.labels,...e.metrics.map(m=>m.value+" "+m.label),country(e.country),report(e).label].join(" ").toLowerCase().includes(term))));
    const hits=matches.filter(r=>!region.value||r.entry.country===region.value);
    const places=counts(matches,"country"),publishers=counts(hits,"source");
    globe.setCoverage(new Map([...places].filter(([k])=>k!=="ZZ")),region.value);
    $("map-count").textContent=region.value?country(region.value):"All locations";
    $("locations").replaceChildren(...[...places].slice(0,4).map(([key,count])=>{
      const b=button(country(key),()=>select(key),region.value===key);b.append(make("b",String(count)));return b;
    }));
    $("matched").textContent=String(publishers.size);
    $("publishers").replaceChildren(...[...publishers].slice(0,6).map(([key,count])=>{
      const b=button(key,()=>pick(key),source.value===key);
      b.append(make("small",count+(count===1?" match":" matches")));return b;
    }));
    const isText=view==="summary"||view==="insight";
    const metrics=isText?[["Reports",new Set(hits.map(r=>r.entry.issue)).size],["Key points",hits.filter(r=>r.entry.number).length],["Sections",hits.length]]:
      [["Sources",publishers.size],["Locations",new Set(hits.map(r=>r.entry.country).filter(c=>c!=="ZZ")).size],
       [view==="dates"?"Unique dates":view==="sources"?"Profiles":"Updates",hits.length]];
    $("metrics").replaceChildren(...metrics.map(([label,n])=>{
      const d=make("div");d.append(make("dt",String(label)),make("dd",String(n)));return d;
    }));
    $("count").textContent=hits.length+" of "+rows.length+
      (view==="dates"&&!issue.value?" · "+hits.reduce((n,r)=>n+r.versions.length,0)+" original calendar rows":"")+
      (issue.value?" · "+byId.get(issue.value)!.label:" · All reports");
    const size=isText?Math.max(1,hits.length):15;
    const last=Math.max(1,Math.ceil(hits.length/size));
    page=Math.min(last,page);
    $("rows").replaceChildren(...hits.slice((page-1)*size,page*size).map(showRecord));
    if(!hits.length)$("rows").append(make("p","No matching records. Try a different report or reset filters.","empty"));
    $("pages").replaceChildren();
    if(last>1) {
      const turn=(step:number)=>{
        const b=button(step<0?"← Previous":"Next →",()=>{page+=step;draw();$("results").focus();});
        b.disabled=page+step<1||page+step>last;return b;
      };
      $("pages").append(turn(-1),make("span",page+" / "+last),turn(1));
    }
  }
  function rebuild(){
    const selected=issue.value?[byId.get(issue.value)!]:issues;
    const current=selected[0];
    const items=selected.flatMap(d=>d.items);
    const text=view==="summary"||view==="insight";
    document.body.dataset.view=view;
    document.body.classList.toggle("reading",text);
    document.title=titles[view]+" · AI Climate Monitor";
    nav.querySelectorAll("a").forEach(n=>{
      if(n.hash==="#"+view)n.setAttribute("aria-current","page");else n.removeAttribute("aria-current");
    });
    $("heading").textContent=titles[view];
    $("subtitle").textContent={
      updates:"Climate research and policy updates by publisher location.",
      dates:"One entry per event or deadline. Expand its history to compare reports.",
      summary:"Full executive summaries in report order, including themes, deadlines and coverage notes.",
      insight:"Key developments and time-sensitive items selected in the original reports.",
      sources:"Publishers and calendar hosts across the selected reports."
    }[view];
    $("edition").textContent=current.label;
    $("sample").textContent=month(current.month)+" · Private";
    document.querySelector(".report h3")!.textContent=issue.value?"Selected report":"Latest report";
    const link=$<HTMLAnchorElement>("download");link.href=current.pdf;link.download="";
    if(view==="dates") {
      rows=data.events.flatMap(({latest,versions})=>{
        const entry=issue.value?versions.find(v=>v.issue===issue.value):latest;
        return entry?[{entry,versions}]:[];
      }).sort((a,b)=>(a.entry.date??"z").localeCompare(b.entry.date??"z")||
        a.entry.dateLabel.localeCompare(b.entry.dateLabel)||a.entry.title.localeCompare(b.entry.title));
    } else if(view==="sources"){
      const profiles=new Map<string,Item>();
      for(const d of selected) {
        for(const s of d.sources)if(!profiles.has(s.name))profiles.set(s.name,{
          issue:s.issue,ref:s.ref,page:s.page,endPage:s.page,title:s.original,text:s.text,host:s.original,
          source:s.name,country:s.country,kind:"updates",dateLabel:"",category:"",labels:"",citation:"",
          date:undefined,endDate:undefined,number:undefined,urls:[],metrics:[]});
        for(const i of d.items)if(i.kind==="events"&&!profiles.has(i.source))profiles.set(i.source,{
          ...i,title:i.host,category:"",dateLabel:"",text:"Calendar host · "+i.title,urls:[]});
      }
      rows=[...profiles.values()].sort((a,b)=>a.source.localeCompare(b.source)).map(entry=>({entry,versions:[entry]}));
    } else {
      const list=items.filter(i=>view==="updates"?i.kind==="updates":i.kind==="summary" &&
        (view==="summary"||i.number||i.title.replace(/\s/g,"").toUpperCase().includes("TIME-SENSITIVE")));
      if(view==="updates")list.sort((a,b)=>(b.date??report(b).month).localeCompare(a.date??report(a).month));
      rows=list.map(entry=>({entry,versions:[entry]}));
    }
    source.replaceChildren(new Option("All sources",""));
    region.replaceChildren(new Option("All locations",""));
    for(const s of [...counts(rows,"source").keys()].sort())source.add(new Option(s,s));
    for(const c of [...counts(rows,"country").keys()].sort((a,b)=>country(a).localeCompare(country(b))))region.add(new Option(country(c),c));
    if(pendingSource){
      if([...source.options].some(o=>o.value===pendingSource))source.value=pendingSource;
      else q.value=pendingSource;
      pendingSource="";
    }
    globe.focus("","");filter();
  }
  let pendingSource="";
  function route(){
    const hash=location.hash.slice(1);
    if(hash==="results")return;
    view=Object.hasOwn(titles,hash)?hash as View:hash==="events"?"dates":"updates";
    q.value="";rebuild();
  }
  issue.onchange=rebuild;source.onchange=filter;q.oninput=filter;
  region.onchange=()=>{globe.focus(region.value,"");filter();};
  $("reset").onclick=()=>{issue.value=q.value="";rebuild();};
  window.addEventListener("hashchange",route);route();
}
