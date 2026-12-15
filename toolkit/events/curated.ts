import {existsSync,renameSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import type {DateCollection,DateReview} from "../../contracts/archive.ts";
import {dateSection,dateStatus,localDay,multipleWindows} from "../../web/events/filters.ts";
import type {Dashboard} from "../dashboard/data.ts";
import {digest,format,read,save} from "../workspace.ts";
import {occurrenceId} from "./deduplicate.ts";

const validDay=(s:string)=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s);
const statuses=["Scheduled","Official forecast","Estimated","Long-term target","Unscheduled","Published","Resolved","Superseded","Expired"];

export function reviewDates(data:Dashboard,review:DateCollection){
  if(!validDay(review.asOf)||Object.keys(review.entries).length!==data.events.length)
    throw Error("Expected a review date and one decision per event");
  const updates=new Map(data.issues.flatMap(d=>d.items.filter(x=>x.kind==="updates").map(x=>[occurrenceId(x),x] as const)));
  return data.events.map(({id,latest,versions})=>{
    const key=occurrenceId(latest),input=review.entries[key];
    const fail=():never=>{throw Error("Check date review for "+key);};
    if(!input||!statuses.includes(input.status)||input.category==="WATCH"||!/^[A-Z][A-Z ]+$/.test(input.category)||
      (input.status!=="Scheduled"&&!input.note?.trim()))fail();
    const row:DateReview={...input};
    if(row.url&&(!URL.canParse(row.url)||!/^https:\/\//i.test(row.url)))fail();
    if(row.date&&(!validDay(row.date)||!row.dateLabel||!row.note))fail();
    if(row.status==="Scheduled"&&!row.date){
      if(/\b(inferred|derived|TBC|provisional|tentative)\b|^\s*(~|c\. )/i.test(latest.dateLabel))fail();
      const span=multipleWindows(latest.dateLabel);
      row.date=latest.date??span?.date;
      row.endDate=latest.endDate??span?.endDate;
    }
    if(row.endDate&&(!validDay(row.endDate)||!row.date||row.date>row.endDate))fail();
    if(row.status==="Scheduled"&&!row.date)fail();
    if(row.status==="Scheduled")row.until=row.endDate??row.date;
    if(row.until&&!validDay(row.until)&&!/^20\d\d(?:-(?:0[1-9]|1[0-2]))?$/.test(row.until))fail();
    if(["Estimated","Long-term target","Official forecast"].includes(row.status)&&!row.until)fail();
    if(row.status==="Unscheduled"&&row.until)fail();
    const evidence=(row.updates??[]).map(ref=>updates.get(ref)??fail());
    if(row.status==="Published"&&(!evidence.length&&!row.url||!row.date||row.date>review.asOf))fail();
    const section=dateSection(row,review.asOf);
    return {id,key,asOf:review.asOf,section,status:dateStatus(row,section),review:row,latest,versions:versions.map(occurrenceId),evidence};
  });
}

// Each file is a checked snapshot. Never connect to or rewrite the intake database.
export function curatedDates({folder,data}:{folder:string;data:Dashboard}) {
  const path=join(folder,"date-review.json");
  const prior=existsSync(path)?read(path) as DateCollection:undefined;
  const keys=data.events.map(g=>occurrenceId(g.latest));
  if(!prior||keys.some(k=>!prior.entries[k])){
    const entries=Object.fromEntries(data.events.map(({latest},i)=>[keys[i],prior?.entries[keys[i]]??
      {category:latest.category,status:"Review",title:latest.title,dateLabel:latest.dateLabel}]));
    const pending=join(folder,"pending-dates-"+digest(format(entries)).slice(0,12)+".json");
    if(!existsSync(pending))save(pending,{asOf:localDay(),entries});
    throw Error("Review new or changed dates before creating date-review.json. See "+pending);
  }
  const rows=reviewDates(data,prior);
  const content=rows.map(r=>JSON.stringify(r));
  const revision=digest(JSON.stringify(content));
  const output=join(folder,"dates-"+revision.slice(0,16)+".sqlite");
  if(!existsSync(output)){
    const tmp=output+"."+process.pid+".tmp";
    const db=new DatabaseSync(tmp);
    try{
      db.exec("BEGIN; CREATE TABLE events (event_id TEXT PRIMARY KEY, payload TEXT NOT NULL CHECK(json_valid(payload)));");
      const insert=db.prepare("INSERT INTO events VALUES (?,?)");
      rows.forEach((r,i)=>insert.run(r.id,content[i]));
      db.exec(`CREATE VIEW dates AS SELECT event_id, payload->>'$.asOf' AS reviewed_on,
        payload->>'$.section' AS section_at_review, payload->>'$.status' AS status, payload->>'$.review.status' AS decision,
        payload->>'$.review.category' AS category, payload->>'$.latest.source' AS source,
        coalesce(payload->>'$.review.title',payload->>'$.latest.title') AS title,
        coalesce(payload->>'$.review.dateLabel',payload->>'$.latest.dateLabel') AS date_label,
        payload->>'$.review.date' AS start_date, payload->>'$.review.endDate' AS end_date,
        payload->>'$.review.until' AS window_end, payload->>'$.review.note' AS note,
        payload->>'$.key' AS latest_ref, payload->'$.versions' AS history,
        payload->'$.evidence' AS linked_updates, coalesce(payload->>'$.review.url',
          CASE WHEN payload->>'$.status'='Published' THEN payload->>'$.evidence[0].urls[0]' END,
          payload->>'$.latest.urls[0]') AS source_url
        FROM events; COMMIT;`);
    }finally{db.close();}
    renameSync(tmp,output);
  }
  const db=new DatabaseSync(output,{readOnly:true});
  try{
    const stored=db.prepare("SELECT payload FROM events ORDER BY rowid").all();
    if(stored.length!==content.length||stored.some((r,i)=>r.payload!==content[i]))throw Error("Calendar database mismatch");
    const entries:DateCollection["entries"]={};
    for(const record of stored){
      const row=JSON.parse(String(record.payload));
      entries[row.key]=row.review;
    }
    const totals=db.prepare("SELECT section_at_review AS section,count(*) AS count FROM dates GROUP BY section_at_review").all();
    return {output,revision,totals,curated:{asOf:prior.asOf,entries}};
  }finally{db.close();}
}
