export type ChangeDetection = (previousDigest:string, currentDigest:string)=>Promise<{candidateRefs:string[]}>;
