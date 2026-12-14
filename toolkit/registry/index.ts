import {validateSources} from "../../contracts/index.ts";
import {sql,jsonb} from "../storage/index.ts";

export function register(value: unknown) {
  validateSources(value);
  sql(`INSERT INTO climate.sources (id,profile)
    SELECT s->>'id',s FROM jsonb_array_elements(${jsonb(value)}) s
    ON CONFLICT(id) DO UPDATE SET profile=excluded.profile,updated_at=now()
    WHERE climate.sources.profile IS DISTINCT FROM excluded.profile;`);
}
export function registry() {
  const rows: unknown=JSON.parse(sql("SELECT coalesce(jsonb_agg(profile ORDER BY id),'[]') FROM climate.sources;"));
  validateSources(rows);
  return rows;
}
