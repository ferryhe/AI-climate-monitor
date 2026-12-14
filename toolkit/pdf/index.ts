import {monthKey} from "../../contracts/index.ts";
import {updates} from "../updates/index.ts";
import {summary} from "../summary/index.ts";
import {events} from "../events/index.ts";
import {compact,type Draft} from "./model.ts";
export {convert,archive} from "./archive.ts";

export function extract(text: string, annotations: string, month: string, sha256: string): Draft {
  monthKey(month);
  const restricted = /INTERNALUSEONLY|NOTFOREXTERNAL|CONFIDENTIAL|COMMITTEEUSEONLY|DISTRIBUTEDTOVOLUNTEERS/.test(compact(text));
  const pages = text.replace(/\f\s*$/,"").split("\f").map((raw,i)=>({
    page:i+1, lines:raw.split(/\r?\n/).filter(l=>l.trim() && !/NOTFOREXTERNAL|SEEDISCLAIMERONCOVER/.test(compact(l)))
  }));
  const pageLinks: Draft["pageLinks"]={};
  for (const line of annotations.split(/\r?\n/)) {
    const match=/^\s*(\d+)\s+\S+\s+(https?:\/\/\S+)/.exec(line);
    if (!match) continue;
    const links=pageLinks[Number(match[1])] ??= [];
    if (!links.includes(match[2])) links.push(match[2]);
  }
  const candidates=[updates,summary,events].flatMap(parse=>parse(pages));
  if (!candidates.length) throw Error("Unrecognized PDF layout. Review the extracted text or supply a structured JSON edition.");
  return {month,sha256,restricted,pages:pages.length,candidates,pageLinks};
}
