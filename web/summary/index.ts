import {card, date, type Row} from "../shared/index.ts";
export const summary = (row: Row) => card(row, date(row.item!.date));
