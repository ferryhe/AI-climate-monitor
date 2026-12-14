import {fileURLToPath} from "node:url";
import {join, resolve, relative, isAbsolute} from "node:path";
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {createHash} from "node:crypto";

export const checkout = fileURLToPath(new URL("../", import.meta.url));
export const workspace = resolve(checkout,"..");
export const local = join(workspace,"local-information");
export const digest = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
export const read = (path: string): unknown => JSON.parse(readFileSync(path,"utf8").replace(/^\uFEFF/,""));
export const format = (data: unknown) => JSON.stringify(data,null,2) + "\n";
export function save(path: string, data: unknown) {
  writeFileSync(path,format(data),{flag:"wx"});
}
export function prepare() {
  for (const name of ["inbox","review","postgres","backups","snapshots","export"])
    mkdirSync(join(local,name),{recursive:true});
}
export function within(root: string, path: string) {
  const rel = relative(root,path);
  return !isAbsolute(rel) && !rel.startsWith("..");
}
