import {readFileSync,writeFileSync,existsSync,copyFileSync} from "node:fs";
import {join} from "node:path";
import {checkout,workspace,digest,format} from "../workspace.ts";
import {loadBatch,type Dashboard} from "./data.ts";
import {linkOriginals,type Original} from "./links.ts";
import {readHighlights,type Briefing} from "../insight/highlights.ts";
import {companions} from "../insight/companion.ts";
import {curatedDates} from "../events/curated.ts";
import type {DateCollection} from "../../contracts/archive.ts";
import ts from "typescript";

const contents=(name:string)=>readFileSync(join(checkout,name),"utf8");
const inline=(path:string)=>ts.transpileModule(contents(path),{compilerOptions:{
  target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.ESNext
}}).outputText;

export function render(data:Dashboard & {briefings?:Briefing[];links?:Record<string,Original>;companions?:ReturnType<typeof companions>;curated?:DateCollection}) {
  // Only type imports are allowed here. Inline the local scripts so file://
  // works without opening a server, hosting PDFs or requesting external APIs.
  const geo=contents("docs/data/country-boundaries.json");
  const vendor=["array","geo"].map(name=>`<script>${contents("docs/vendor/d3-"+name+".v3.min.js")}</script>`).join("\n");
  const payload=JSON.stringify(data).replaceAll("<","\\u003c");
  const script=`${inline("web/theme.ts")}
${inline("web/globe/engine.ts")}
${inline("web/events/filters.ts")}
${inline("web/summary/sections.ts")}
${inline("web/shared/disclosures.ts")}
${inline("web/archive/view.ts")}
showArchive(JSON.parse(document.querySelector("#dataset").textContent),mountGlobe,parseCountries(${geo}),calendarFilters,summarySections,recordDetails);`;
  const css=["docs/globe.css","docs/site.css","docs/archive.css","docs/theme.css"].map(contents).join("\n");
  return contents("docs/index.html")
    .replace(/<link rel="stylesheet"[\s\S]*?<\/script>/,()=>`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">
<style>${css}</style>`)
    .replace('href="./"','href="#updates"')
    .replace("<footer>AI Climate Monitor",'<footer><a href="Report-Archive.html">PDF archive ↗</a>')
    .replace("Report month","Report edition")
    .replace("By publisher location","By source location")
    .replace("Map data © Natural Earth","Private review · Locations refer to source organizations · Map data © Natural Earth")
    .replace("</body>",()=>`<script type="application/json" id="dataset">${payload}</script>
${vendor}<script type="module">${script}</script></body>`);
}

export function dashboard(folder:string) {
  const batch=loadBatch(folder);
  const {issues,events}=batch.data;
  const output=join(workspace,"Climate-Monitor.html");
  const archive=join(workspace,"Report-Archive.html");
  const curated=existsSync(join(batch.folder,"date-review.json"))?curatedDates(batch).curated:undefined;
  const html=render({...batch.data,curated,briefings:readHighlights(batch.folder,batch.data),links:linkOriginals(batch),companions:companions(batch)});
  const summaryParts=issues.flatMap(i=>i.items.filter(r=>r.kind==="summary")).length;
  const history=events.map(({id,versions,latest,reason})=>({id,reason,latest,versions}));
  const totals={reports:issues.length,updates:issues.flatMap(i=>i.items.filter(r=>r.kind==="updates")).length,
    summaryParts,originalDates:history.reduce((n,g)=>n+g.versions.length,0),
    uniqueDates:events.length,recurring:events.filter(e=>e.versions.length>1).length};
  if(!existsSync(archive) && existsSync(output) && readFileSync(output,"utf8").includes("<title>Report archive · Climate Monitor</title>"))
    copyFileSync(output,archive);
  if(existsSync(output)) {
    const old=readFileSync(output,"utf8");
    if(!old.includes('id="dataset"') && (!existsSync(archive)||digest(old)!==digest(readFileSync(archive))))
      throw Error("Unrecognized local dashboard file");
  }
  const text=existsSync(archive)?html:html.replace('href="Report-Archive.html"',`href="${issues.at(-1)!.review}"`);
  const file=join(batch.folder,"calendar-"+digest(format(history)).slice(0,12)+".json");
  if(!existsSync(file))writeFileSync(file,format({totals,history}),{flag:"wx"});
  writeFileSync(output,text);
  return {output,file,totals};
}
