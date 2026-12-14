import {execFileSync,spawnSync} from "node:child_process";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {checkout,local} from "../workspace.ts";

// Execute psql without a shell. Keep document bytes and credentials off the command line.
function run(command: string, args: string[], input?:string, database="climate_monitor") {
  const native = process.env.CLIMATE_PSQL === "1";
  const result=spawnSync(native ? command : "docker",
    native ? args : ["compose","exec","-T","db",command,"-U","monitor","-d",database,...args],
    {input, cwd:checkout,windowsHide:true,timeout:120000,maxBuffer:128*1024*1024});
  if (result.error) throw result.error;
  if (result.status!==0) throw Error(result.stderr.toString("utf8").slice(0,1500));
  return result.stdout;
}
export function sql(query: string) {
  return run("psql",["-X","-qAt","-v","ON_ERROR_STOP=1"],"SET client_encoding='UTF8';\n"+query+"\n").toString("utf8").trim();
}
export function startLocalDatabase() {
  if(process.env.CLIMATE_PSQL==="1") return;
  const docker=(args:string[])=>execFileSync("docker",args,{cwd:checkout,windowsHide:true,encoding:"utf8",timeout:240000});
  const endpoint=docker(["context","inspect","--format","{{.Endpoints.docker.Host}}"]).trim();
  if(![endpoint,process.env.DOCKER_HOST||endpoint].every(s=>/^(npipe|unix):\/\//.test(s)))
    throw Error("Select a local Docker context first");
  docker(["compose","up","-d","--wait","db"]);
  // An interrupted first boot can leave an initialized cluster without the
  // project database. Serialize concurrent checks on the maintenance connection.
  run("psql",["-X","-w","-qAt","-v","ON_ERROR_STOP=1"],String.raw`
SELECT pg_advisory_lock(hashtext('climate_monitor.bootstrap'));
SELECT 'CREATE DATABASE climate_monitor OWNER monitor'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname='climate_monitor')
\gexec
`,"postgres");
  if(sql("SELECT current_database();")!=="climate_monitor")
    throw Error("Local database verification failed before import");
  console.log("Connected to climate_monitor. Database verified.");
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
