import {execFileSync} from "node:child_process";
import {join} from "node:path";
import {backup,jsonb,migrate,sql} from "../storage/index.ts";
import {checkout,digest,save} from "../workspace.ts";
import type {Draft} from "../pdf/model.ts";
import {loadBatch} from "./data.ts";

export type History={id:string;latest:{issue:string;ref:string};versions:{issue:string;ref:string}[]};
export function importHistory(drafts:Draft[],groups:History[]) {
  const hashes=drafts.map(d=>digest(JSON.stringify(d)));
  const groupData=groups.map(g=>({id:g.id,issue:g.latest.issue,ref:g.latest.ref,
    versions:g.versions.map(v=>({issue:v.issue,ref:v.ref}))}));
  const run=digest(JSON.stringify([hashes,groupData]));
  if(!drafts.length || new Set(drafts.map(x=>x.sha256)).size!==drafts.length ||
    drafts.some(d=>!d.restricted || !/^[a-f0-9]{64}$/.test(d.sha256) || !/^\d{4}-\d{2}$/.test(d.month)))
    throw Error("Expected unique private drafts");
  const candidates=drafts.flatMap(d=>d.candidates);
  const expected=[drafts.length,candidates.filter(x=>x.kind==="updates").length,
    candidates.filter(x=>x.kind==="summary").length,candidates.filter(x=>x.kind==="events").length,groups.length];
  const evidence=drafts.flatMap(d=>d.candidates.filter(x=>x.kind==="events").map(x=>d.sha256+"/"+x.ref));
  const members=groups.flatMap(g=>g.versions.map(v=>v.issue+"/"+v.ref));
  if(JSON.stringify(members.sort())!==JSON.stringify(evidence.sort()) ||
    groups.some(g=>g.versions.at(-1)?.issue!==g.latest.issue || g.versions.at(-1)?.ref!==g.latest.ref))
    throw Error("Calendar membership mismatch");
  const statements=drafts.map((d,i)=>`INSERT INTO climate.intake (digest,document_sha256,month,draft)
    VALUES ('${hashes[i]}','${d.sha256}','${d.month}-01',${jsonb(d)}) ON CONFLICT DO NOTHING;`);
  const result=sql(`BEGIN;
    ${statements.join("\n")}
    INSERT INTO climate.private_batches (revision,digests,calendar)
      VALUES ('${run}',${jsonb(hashes)},${jsonb(groupData)}) ON CONFLICT DO NOTHING;
    DO $verify$
    DECLARE counters integer[];
    BEGIN
      WITH batch AS (SELECT * FROM climate.private_batches WHERE revision='${run}'),
      selected AS (SELECT i.* FROM climate.intake i JOIN batch b ON b.digests ? i.digest)
      SELECT ARRAY[(SELECT count(*) FROM selected), count(*) FILTER(WHERE section='updates'),
        count(*) FILTER(WHERE section='summary'),count(*) FILTER(WHERE section='events'),
        (SELECT count(*) FROM climate.private_dates WHERE revision='${run}')]::integer[]
        INTO counters FROM climate.candidates JOIN selected USING(digest);
      IF counters <> ARRAY[${expected.join(",")}] THEN RAISE EXCEPTION 'Intake verification failed %', counters; END IF;
    END $verify$;
    COMMIT;
    SELECT revision FROM climate.private_batches WHERE revision='${run}';`);
  if(result!==run)throw Error("Batch verification failed");
  const [reports,updates,summaryParts,dateOccurrences,uniqueDates]=expected;
  return {revision:run,reports,updates,summaryParts,dateOccurrences,uniqueDates};
}

export function importBatch(folder:string) {
  const {data,drafts}=loadBatch(folder);
  if(process.env.CLIMATE_PSQL!=="1") {
    const docker=(args:string[])=>execFileSync("docker",args,{cwd:checkout,windowsHide:true,encoding:"utf8",timeout:240000});
    // Do not send confidential drafts to a remote Docker context.
    const endpoint=process.env.DOCKER_HOST || docker(["context","inspect","--format","{{.Endpoints.docker.Host}}"]).trim();
    if(!/^(npipe|unix):\/\//.test(endpoint)) throw Error("Select a local Docker context first");
    docker(["version","--format","{{.Server.Version}}"]);
    docker(["compose","up","-d","--wait","db"]);
  }
  migrate();
  const result=importHistory(drafts,data.events);
  const receipt={...result,backup:backup(),verifiedAt:new Date().toISOString()};
  save(join(folder,"import-"+Date.now()+".json"),receipt);
  return receipt;
}
