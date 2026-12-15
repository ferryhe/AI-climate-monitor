import {join} from "node:path";
import {validateEdition,validateCatalog} from "../contracts/index.ts";
import {approve,saveIntake,submit} from "./edition/index.ts";
import {register,registry} from "./registry/index.ts";
import {convert,archive} from "./pdf/index.ts";
import {resolveDraft,type Decision} from "./pdf/resolve.ts";
import type {Draft} from "./pdf/model.ts";
import {brief} from "./insight/index.ts";
import {importInsight} from "./insight/companion.ts";
import {candidates,highlights} from "./insight/highlights.ts";
import {backup,migrate,startLocalDatabase} from "./storage/index.ts";
import {stage} from "./release/index.ts";
import {local,prepare,read,save,format} from "./workspace.ts";
import {importBatch} from "./dashboard/database.ts";
import {dashboard} from "./dashboard/index.ts";
import {loadBatch} from "./dashboard/data.ts";
import {curatedDates} from "./events/curated.ts";
import {publicArchive} from "./release/archive.ts";

const [task,...args]=process.argv.slice(2);
function arg(n:number) {
  if (!args[n]) throw Error("Missing argument "+(n+1)+" for "+task);
  return args[n];
}
const tasks:Record<string,()=>unknown>={
  migrate:()=>{startLocalDatabase();migrate();},
  backup,
  registry:()=>args.length ? register(read(arg(0))) : registry(),
  pdf:()=>{convert(arg(0),arg(1));},
  archive:()=>archive(arg(0)),
  "import-batch":()=>importBatch(arg(0)),
  dashboard:()=>dashboard(arg(0)),
  "curate-dates":()=>{
    const {output,revision,totals}=curatedDates(loadBatch(arg(0)));
    return {output,revision,totals};
  },
  "public-archive":()=>publicArchive(arg(0),args[1]),
  highlights:()=>highlights(arg(0)),
  "import-insight":()=>importInsight(arg(0)),
  "highlight-candidates":()=>candidates(arg(0)),
  intake:()=>saveIntake(read(arg(0)) as Draft),
  resolve:()=>{
    const edition=resolveDraft(read(arg(0)) as Draft,read(arg(1)) as Decision,registry());
    const path=join(local,"review",edition.month+"-"+Date.now()+".json");
    save(path,edition);
    return path;
  },
  insight:()=>{
    const edition=read(arg(0));
    if (args[1]) {
      const catalog=read(arg(1));
      validateCatalog(catalog);
      validateEdition(edition,catalog.sources);
    } else validateEdition(edition,registry());
    return brief(edition);
  },
  submit:()=>submit(read(arg(0))),
  approve:()=>approve(arg(0),arg(1)),
  stage
};
try {
  if (!Object.hasOwn(tasks,task)) throw Error("Commands: "+Object.keys(tasks).join(", "));
  prepare();
  const output=tasks[task]();
  if (output!==undefined) console.log(typeof output==="string"?output:format(output));
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode=1;
}
