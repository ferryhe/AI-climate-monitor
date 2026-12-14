import {copyFileSync, constants, existsSync, mkdirSync, writeFileSync} from "node:fs";
import {randomBytes} from "node:crypto";
import {join} from "node:path";
import {checkout,local,prepare,workspace} from "../workspace.ts";

prepare();
const secret = join(local,"postgres-password");
if (!existsSync(secret)) writeFileSync(secret,randomBytes(32).toString("hex"),{flag:"wx",mode:0o600});
for (const stage of ["registry","pdf","insight","release"]) {
  const folder = join(workspace,"local-skills","climate-"+stage);
  mkdirSync(folder,{recursive:true});
  const destination = join(folder,"SKILL.md");
  if (!existsSync(destination)) copyFileSync(join(checkout,"toolkit",stage,"SKILL.md"),destination,constants.COPYFILE_EXCL);
}
console.log("Workspace ready. Existing local instructions and database credentials were preserved.");
