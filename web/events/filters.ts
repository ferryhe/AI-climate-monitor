// Shared by the site and the single-file archive. Dates are local calendar
// days. Keep partial dates out of both precise ranges.
import type {DateReview} from "../../contracts/archive.ts";
type CalendarItem = {date?:string; endDate?:string; dateLabel?:string; category?:string};
// Only use the outer bounds for sorting and expiry. The gaps are not event days.
export function multipleWindows(label:string) {
  const year=label.match(/ (20\d\d)$/)?.[1];
  if(!year)return;
  const windows=label.slice(0,-5).split(/,\s*(?:and\s+)?|\s+and\s+/i);
  if(windows.length<2)return;
  const months="Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  let date="",endDate="";
  for(const part of windows){
    const m=/^(\d{1,2})\s*[-–—]\s*(\d{1,2}) ([A-Z][a-z]{2})$/.exec(part);
    if(!m)return;
    const month=months.indexOf(m[3])+1;
    const start=Number(m[1]),end=Number(m[2]);
    if(!month||start<1||end<start||end>new Date(Date.UTC(Number(year),month,0)).getUTCDate())return;
    const prefix=year+"-"+String(month).padStart(2,"0")+"-";
    const first=prefix+m[1].padStart(2,"0");
    if(first<=endDate)return;
    date||=first;
    endDate=prefix+m[2].padStart(2,"0");
  }
  return {date,endDate,windows};
}
export function localDay(now=new Date()) {
  return [now.getFullYear(),now.getMonth()+1,now.getDate()].map(n=>String(n).padStart(2,"0")).join("-");
}
export function dateSection(review:DateReview,today:string) {
  if(["Published","Resolved","Superseded","Expired"].includes(review.status))return "history";
  if(review.until && review.until<today.slice(0,review.until.length))return "history";
  return review.status==="Scheduled"?"upcoming":"watch";
}
export function dateStatus(review:DateReview,section:string) {
  if(section==="history"){
    if(review.status==="Scheduled")return "Date passed";
    if(["Estimated","Official forecast","Long-term target"].includes(review.status))return "Window passed · outcome unverified";
  }
  return review.status;
}
export function inPeriod(item:CalendarItem, period:string, today:string) {
  if(period==="all") return true;
  const closed=/\b(SUPERSEDED|EXPIRED)\b/i.test(item.dateLabel??"");
  if(period==="uncertain") return !item.date && !closed;
  if(closed) return period==="past";
  if(!item.date) return false;
  const past=(item.endDate||item.date)<today;
  return period==="past"?past:!past;
}
export function calendarFilters(refresh:()=>void) {
  const period=document.querySelector<HTMLSelectElement>("#period")!;
  const type=document.querySelector<HTMLSelectElement>("#event-type")!;
  const category=(item:CalendarItem)=>item.category||"EVENT";
  period.onchange=type.onchange=refresh;
  return {
    period,type,multipleWindows,dateSection,dateStatus,localDay,
    reset(){period.value="upcoming";type.value="";},
    show(active:boolean,items:CalendarItem[],preferred=type.value) {
      period.parentElement!.hidden=type.parentElement!.hidden=!active;
      if(!active)return;
      const types=[...new Set(items.map(category))].sort();
      type.replaceChildren(new Option("All types",""),...types.map(t=>new Option(t,t)));
      if(types.includes(preferred))type.value=preferred;
    },
    predicate(){
      const today=localDay();
      return (item:CalendarItem)=>(!type.value||type.value===category(item))&&inPeriod(item,period.value,today);
    },
    empty(){
      const message=document.createElement("p");
      message.className="empty";
      message.textContent="No matching dates for the selected period. ";
      if(period.value!=="all"){
        const all=document.createElement("button");
        all.textContent="Show all dates";
        all.onclick=()=>{period.value="all";refresh();};
        message.append(all);
      }else message.append("Try resetting the filters.");
      return message;
    }
  };
}
