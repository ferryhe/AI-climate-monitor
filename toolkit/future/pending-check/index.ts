export type PendingCheck = (month:string)=>Promise<{ref:string;reason:string}[]>;
