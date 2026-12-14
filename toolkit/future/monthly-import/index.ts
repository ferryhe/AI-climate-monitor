// Deferred. A scheduler may supply PDFs or reviewed JSON without changing the reader.
export type MonthlyImport = (month:string, inputs:string[])=>Promise<{drafts:string[]}>;
