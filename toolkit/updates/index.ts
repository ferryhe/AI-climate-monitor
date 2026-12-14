import {clean,compact,dates,type Page,type Candidate} from "../pdf/model.ts";

// Numbered organization sections can span pages. Keep the source label as a
// hint until the reviewer resolves the numbered item to a registered publisher.
export function updates(pages: Page[]) {
  const out: Candidate[]=[];
  let publisherHint = "";
  let current: Candidate | undefined;
  let inUpdates = false;
  for (const {page,lines} of pages) {
    for (const line of lines) {
      if (inUpdates && /^\s*Appendix [A-Z]\b/i.test(line)) return out;
      if (/^(Website:\s*)?[\w-]+(\.[\w-]+)+\b/.test(line)) {
        publisherHint=clean(line.replace(/^Website:\s*/,""));
        current=undefined;
      }
      if (compact(line)==="UPDATES") { inUpdates=true;current=undefined;continue; }
      if (!inUpdates) continue;
      const start = /^ {0,4}(\d{1,4})(?:\s{2,}(\S.*)|\s*)$/.exec(line);
      if (start) {
        current={kind:"updates",ref:"u"+start[1],page,publisherHint,title:clean(start[2] ?? ""),text:""};
        out.push(current);
        continue;
      }
      if (!current) continue;
      if (/^\s*(?:📎\s*)?Sources?\s*:|^UPCOMING EVENTS/i.test(line)) { current=undefined;continue; }
      const legacy=/^\s*(IN WINDOW|OUTSIDE WINDOW|STRUCTURAL FINDING|OPEN CONSULTATION|DATE UNCONFIRMED|UPDATED \d+ [A-Z]{3}|\d+–\d+ [A-Z]{3})\s{2,}(.+)$/.exec(line);
      if (legacy && !current.dateLabel) {
        const raw=legacy[2].split(/\s{2,}/)[0];
        current.dateLabel=clean(legacy[1]+" "+raw);
        if (/WINDOW|^\d/.test(legacy[1])) current.date=dates(raw).date;
        continue;
      }
      const label = /^\s*((?:ON OR BEFORE |BY C\. )?\d{1,2}(?:[–-]\d{1,2})?\s+[A-Z]{3,9}\s+20\d\d)\b/i.exec(line);
      if (label && !current.dateLabel) {
        current.dateLabel=label[1];
        const range=dates(label[1]);
        if (!range.endDate && range.date) current.date=range.date;
      } else if (current.dateLabel) current.text=clean(current.text+" "+line);
      else current.title=clean(current.title+" "+line);
    }
  }
  return out;
}
