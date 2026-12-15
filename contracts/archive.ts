// Display records only. PDF digests, intake paths and review decisions stay outside the site.
export type Entry={
  issue:string;ref:string;kind:"updates"|"events"|"summary";source:string;country:string;
  title:string;text:string;host:string;dateLabel:string;date?:string;endDate?:string;
  category:string;number?:number;urls:string[];metrics:{value:string;label:string}[];
  labels?:string;citation?:string;page:number;endPage:number;via?:string;
  summaryLinks?:{start:number;links:{title:string;url:string;related?:boolean}[]}[];
};
export type Profile={name:string;country:string;issue:string;ref:string;page:number;original:string;text:string};
export type Issue={issue:string;label:string;month:string;items:Entry[];sources:Profile[];pdf?:string};
type Pick={ref:string;reason:string};
export type Highlights={issue:string;introduction:string;dates:Pick[];updates:Pick[]};
export type Companion={
  issue:string;pdf?:string;introduction:string;notice?:string;
  sections:{title:string;entries:Pick[];note?:string}[];
  decisions?:{ref:string;cells:string[]}[];
};
export type DateReview={
  status:"Scheduled"|"Official forecast"|"Estimated"|"Long-term target"|"Unscheduled"|"Published"|"Resolved"|"Superseded"|"Expired";
  category:string;note?:string;until?:string;date?:string;endDate?:string;dateLabel?:string;
  title?:string;updates?:string[];url?:string;
};
export type DateCollection={asOf:string;entries:Record<string,DateReview>};
export type Archive={
  curated?:DateCollection;
  companions?:Companion[];
  issues:Issue[];events:{versions:Entry[];latest:Entry}[];briefings?:Highlights[];
  highlights?:Map<string,Entry>;
  links?:Record<string,{url:string;via:string;printed?:string[]}>;
};
export type View="updates"|"dates"|"summary"|"insight"|"sources";
export type LazyArchive={
  prepare(view:View,issue:string):Promise<void>;
  search(issue:string):Promise<void>;
  searchable(entry:Entry):string;
  page(entries:Entry[]):Promise<void>;
};
// The position of a row determines its page. It carries just the keys needed
// for filters, chronological ordering and every source/location count.
export type ArchiveIndex={
  version:2;
  editions:{issue:string;label:string;month:string}[];
  sources:[string,string][];
  rows:[edition:number,ref:number,source:number,day:string][];
  first:Entry[];
  files:Record<string,string>;
};
export type Selections={briefings:Highlights[];entries:Entry[];companions?:PickCompanion[]};
type PickCompanion=Omit<Companion,"pdf"|"notice"|"decisions">;
