export type SourceSnapshot = (sourceId:string, asOf:string)=>Promise<{digest:string;localPath:string}>;
