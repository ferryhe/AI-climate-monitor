import type {Item} from "../../../contracts/index.ts";
export type DailyUpdates = (date:string, updates:(Item & {kind:"updates"})[])=>Promise<{reviewId:string}>;
