import {relative,sep} from "node:path";
import type {Report} from "./report.ts";
export const href=(base:string,file:string)=>relative(base,file).split(sep).map(encodeURIComponent).join("/");
const esc=(s:unknown)=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;")
  .replaceAll(">","&gt;").replaceAll('"',"&quot;");
const title=(edition:string)=>edition==="monthly"?"Inaugural report":"Edition "+edition;

function page(name:string,body:string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'">
<title>${esc(name)} · Climate Monitor</title><style>
*{box-sizing:border-box}body{margin:0;background:#f6f8f8;color:#162f3c;font:16px/1.58 system-ui,sans-serif}
main{max-width:1120px;margin:auto;padding:36px clamp(15px,4vw,48px) 70px} h1,h2,h3,p{margin:.4em 0}
h1{font-size:clamp(32px,5vw,54px);letter-spacing:-.045em;line-height:1.12}h2{letter-spacing:-.025em;margin-top:1.6em}
small,footer{color:#476472;font-size:14px}a{color:#00665d;text-underline-offset:3px;font-weight:600}
header{font-size:12px;letter-spacing:.12em;color:#00665d;font-weight:750;text-transform:uppercase}
nav{display:flex;flex-wrap:wrap;gap:8px 20px;margin:22px 0;padding:12px 0;border-block:1px solid #c3d6d5}
article,.sheet,aside{background:white;border:1px solid #dce6e5;padding:16px 21px;border-radius:10px;margin:12px 0;overflow-wrap:anywhere}
aside{background:#fff9e9;border-color:#edd6a9;color:#684714}summary{cursor:pointer;font-weight:600;color:#00665d}
details{margin-top:9px;font-size:14px}section{scroll-margin-top:20px}input{font:inherit;width:100%;padding:10px 14px;border:1px solid #94adaa;border-radius:6px}
.sheet{overflow:auto;padding:0}table{border-collapse:collapse;width:100%;text-align:left;white-space:nowrap;font-variant-numeric:tabular-nums}
td,th{padding:13px 15px;border-bottom:1px solid #deebea}th{background:#e5efee;color:#31545a;font-size:13px}
footer{margin-top:2em}article p{max-width:89ch;white-space:pre-line}b{color:#00665d}
</style></head><body><main id="top"><header>Climate Monitor &nbsp; / &nbsp; Private review</header><h1>${esc(name)}</h1>${body}
<footer>Original wording and local references for review. Verify positions and links against the PDF before relying on an entry.</footer></main></body></html>`;
}

type RecordInfo={page:number;endPage:number;urls:string[]};
export function reader(report:Report,pdf:string) {
  const {common,sourceData,summary,updates,events,supplemental,validation:v}=report;
  const block=(row:RecordInfo,meta:string,heading:string,body:string,extra="")=>`<article>
    <small>${esc(meta)} &nbsp; · &nbsp; <a href="${pdf}#page=${row.page}">p. ${row.page}${row.page===row.endPage?"":"–"+row.endPage}</a></small>
    <h3>${esc(heading)}</h3><p>${esc(body)}</p>${extra?`<small>${esc(extra)}</small>`:""}
    ${row.urls.length?`<details><summary>Embedded URLs (${row.urls.length})</summary>${row.urls.map(s=>`<p>${esc(s)}</p>`).join("")}</details>`:""}</article>`;
  const groups=[
    ["Sources","sources",[
      ...sourceData.publishers.map(p=>block(p,p.ref+" · "+(p.registryRef??(p.watch?"Cross-cutting watch":"Body section")),
        p.name,p.context,"Updates · "+p.updates.join(", "))),
      ...sourceData.coverage.map(r=>block(r,r.ref+" · "+r.status,r.name,r.basis,r.abbreviation)),
      ...sourceData.publications.map(p=>block(p,"Publication index · "+p.organization,p.title,p.dateLabel,p.linkText))
    ]],
    ["Updates","updates",updates.map(u=>block(u,u.ref+" · "+u.publisherHint+" · "+u.labels,u.title,u.text,
      u.printedAddresses.length?u.citation+" | Printed only · "+u.printedAddresses.join(" · "):u.citation))],
    ["Dates","dates",events.map(e=>block(e,e.ref+" · "+e.category+" · "+e.dateLabel,e.title,e.text,e.publisherHint))],
    ["Executive summary","executive-summary",summary.map(s=>block(s,s.ref,s.title,s.text,
      s.metrics.map(m=>m.value+" · "+m.label).join(" | ")))],
    ["Supplementary notes","",supplemental.map(r=>block(r,r.publisherHint,r.heading,r.text.slice(r.heading.length).trim()))]
  ] as const;
  return page(title(common.edition),`<p>${esc(common.month)} &nbsp; · &nbsp; ${common.pages} pages &nbsp; · &nbsp;
    <a href="${pdf}">Original PDF</a> &nbsp; <a href="pages.txt">Full text</a> &nbsp; <a href="validation.json">Checks</a> &nbsp; <a href="evidence.json">Line evidence</a></p>
    <nav>${groups.map(([name,,rows],i)=>rows.length?`<a href="#part${i}">${name}</a>`:"").join("")}</nav>
    ${v.notes.length?`<aside>${v.notes.map(n=>`<p>${esc(n)}</p>`).join("")}</aside>`:""}
    <p><small>${v.uncertainEvents.length} calendar rows and ${v.uncertainUpdates.length} updates retain date labels without an exact start date.</small></p>
    <input type="search" aria-label="Filter entries" placeholder="Filter all sections by text, source, date or reference">
    ${groups.map(([name,json,items],i)=>items.length?`<section id="part${i}"><h2>${name} <small>· <span>${items.length}</span> entries</small></h2>
    <small>${json?`<a href="${json}.json">JSON</a> · `:""}<a href="#top">Back to top</a></small>${items.join("")}</section>`:"").join("")}
    <script>const rows=Array.from(document.querySelectorAll("article"),row=>[row,row.textContent.toLowerCase()]);
    document.querySelector("input").oninput=e=>{const q=e.target.value.trim().toLowerCase();
      for(const [row,text] of rows)row.hidden=!text.includes(q);
      for(const s of document.querySelectorAll("section"))s.querySelector("span").textContent=s.querySelectorAll("article:not([hidden])").length;
    }</script>`);
}

export type Entry={dir:string;file:string;validation:Report["validation"];note?:string};
export function catalogue(base:string,entries:Entry[]) {
  const keys=["pages","sources","updates","dates","developments"] as const;
  const sum=(k:typeof keys[number])=>entries.reduce((s,e)=>s+e.validation.counts[k],0);
  return page("Report archive",`<p>${entries.length} reports &nbsp; · &nbsp; ${sum("pages")} pages &nbsp; · &nbsp;
    ${sum("updates")} updates &nbsp; · &nbsp; ${sum("dates")} calendar entries &nbsp; · &nbsp; ${sum("developments")} key developments</p>
    <p>Open a report to search its four sections and compare entries with the original pages. Each report retains its own numbering.</p>
    <div class="sheet"><table><thead><tr><th>Report</th><th>Period end</th><th>Pages</th><th>Sources</th><th>Updates</th><th>Dates</th><th>Key points</th><th>Original</th></tr></thead><tbody>
    ${entries.map(({dir,file,validation:v})=>`<tr><td><a href="${href(base,dir)}/review.html">${title(v.edition)}</a></td><td>${esc(v.month)}</td>
      ${keys.map(k=>`<td>${v.counts[k]}</td>`).join("")}<td><a href="${href(base,file)}">PDF</a></td></tr>`).join("")}</tbody></table></div>
    <small>Sources count distinct names within each report. Key points count numbered developments. Each executive summary also includes its surrounding narrative.</small>
    <h2>Version and evidence notes</h2>
    ${entries.map(({dir,validation:v,note})=>`<article><b>${title(v.edition)}</b> &nbsp; <a href="${href(base,dir)}/validation.json">Checks</a>
    ${[note,...v.notes].filter(Boolean).map(n=>`<p>${esc(n)}</p>`).join("")}
    <small>Dates without an exact start day · ${v.uncertainEvents.length} calendar entries and ${v.uncertainUpdates.length} updates</small></article>`).join("")}`);
}
