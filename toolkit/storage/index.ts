import {spawnSync} from "node:child_process";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {checkout,local} from "../workspace.ts";

// Execute psql without a shell. Keep document bytes and credentials off the command line.
function run(command: string, args: string[], input?:string) {
  const native = process.env.CLIMATE_PSQL === "1";
  const result=spawnSync(native ? command : "docker",
    native ? args : ["compose","exec","-T","db",command,"-U","monitor","-d","climate_monitor",...args],
    {input, cwd:checkout,windowsHide:true,timeout:120000,maxBuffer:128*1024*1024});
  if (result.error) throw result.error;
  if (result.status!==0) throw Error(result.stderr.toString("utf8").slice(0,1500));
  return result.stdout;
}
export function sql(query: string) {
  return run("psql",["-X","-qAt","-v","ON_ERROR_STOP=1"],"SET client_encoding='UTF8';\n"+query+"\n").toString("utf8").trim();
}
export function jsonb(value: unknown) {
  const hex=Buffer.from(JSON.stringify(value)).toString("hex");
  return "convert_from(decode('"+hex+"','hex'),'UTF8')::jsonb";
}
export function migrate() {
  sql(readFileSync(new URL("001.sql",import.meta.url),"utf8"));
}
export function backup() {
  const path=join(local,"backups",new Date().toISOString().replace(/[:.]/g,"-")+".dump");
  writeFileSync(path,run("pg_dump",["-Fc","--schema=climate"]),{flag:"wx"});
  return path;
}
