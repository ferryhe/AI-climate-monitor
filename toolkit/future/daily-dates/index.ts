import type {Item} from "../../../contracts/index.ts";
export type DailyDates = (date:string, events:(Item & {kind:"events"})[])=>Promise<{reviewId:string}>;
