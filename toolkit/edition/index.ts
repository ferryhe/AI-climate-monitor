import {validateEdition, monthKey, type Source} from "../../contracts/index.ts";
import {registry} from "../registry/index.ts";
import {sql,jsonb} from "../storage/index.ts";
import {digest} from "../workspace.ts";
import type {Draft} from "../pdf/model.ts";

export function saveIntake(draft: Draft) {
  monthKey(draft.month);
  if (!/^[a-f0-9]{64}$/.test(draft.sha256) || !Array.isArray(draft.candidates)) throw Error("Invalid PDF draft");
  const key=digest(JSON.stringify(draft));
  sql(`INSERT INTO climate.intake (digest,document_sha256,month,draft)
    VALUES ('${key}','${draft.sha256}','${draft.month}-01',${jsonb(draft)}) ON CONFLICT DO NOTHING;`);
  return key;
}
export function freeze(edition:unknown, sources:Source[]) {
  validateEdition(edition,sources);
  const used=new Set(edition.items.map(item=>item.sourceId));
  const snapshot=sources.filter(s=>used.has(s.id));
  return {edition, snapshot, revision:digest(JSON.stringify([edition,snapshot]))};
}
export function submit(input:unknown) {
  const {edition,snapshot,revision}=freeze(input,registry());
  if (edition.sample) throw Error("Sample data cannot enter the release queue");
  sql(`INSERT INTO climate.editions(revision,month,edition,source_snapshot)
    VALUES ('${revision}','${edition.month}-01',${jsonb(edition)},${jsonb(snapshot)}) ON CONFLICT DO NOTHING;`);
  return revision;
}
export function approve(revision:string,confirmation:string) {
  if (confirmation!=="--public" || !/^[a-f0-9]{64}$/.test(revision))
    throw Error("Confirm the exact revision and the right to publish with --public");
  const result=sql(`BEGIN;
    LOCK TABLE climate.release_history IN SHARE ROW EXCLUSIVE MODE;
    INSERT INTO climate.release_history(month,revision)
      SELECT month,revision FROM climate.editions WHERE revision='${revision}'
      AND NOT EXISTS(SELECT 1 FROM climate.published WHERE revision='${revision}');
    SELECT revision FROM climate.published WHERE revision='${revision}';
    COMMIT;`);
  if (result!==revision) throw Error("Unknown revision");
  return result;
}
