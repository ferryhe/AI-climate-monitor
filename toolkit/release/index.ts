import {existsSync, mkdirSync, mkdtempSync} from "node:fs";
import {join} from "node:path";
import {validateSources,validateEdition,validateCatalog,type Source,type Edition} from "../../contracts/index.ts";
import {sql} from "../storage/index.ts";
import {checkout,local,save} from "../workspace.ts";

type Publication = {edition:Edition;snapshot:Source[]};
export function bundle(rows:Publication[]) {
  const byId=new Map<string,Source>();
  const editions:Edition[]=[];
  for (const {edition,snapshot} of rows) {
    validateSources(snapshot);
    validateEdition(edition,snapshot);
    if (edition.sample) throw Error("Cannot stage sample data");
    if (edition.reportUrl?.startsWith("reports/") && !existsSync(join(checkout,"docs",edition.reportUrl)))
      throw Error("Missing approved public PDF for "+edition.month);
    for (const source of snapshot) byId.set(source.id,source);
    editions.push(edition);
  }
  const catalog={version:1,months:editions.map(e=>e.month).sort().reverse(),sources:[...byId.values()].sort((a,b)=>a.id.localeCompare(b.id))};
  validateCatalog(catalog);
  return {catalog,editions};
}
export function stage() {
  // One SQL snapshot, ordered by approval so the last approved publisher profile wins.
  const result=sql(`SELECT coalesce(jsonb_agg(jsonb_build_object('edition',edition,'snapshot',source_snapshot)
    ORDER BY sequence),'[]') FROM climate.published;`);
  const {catalog,editions}=bundle(JSON.parse(result));
  const dir=mkdtempSync(join(local,"export","release-"));
  mkdirSync(join(dir,"months"));
  for (const edition of editions) save(join(dir,"months",edition.month+".json"),edition);
  save(join(dir,"catalog.json"),catalog);
  return dir;
}
