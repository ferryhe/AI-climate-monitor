import {card, date, type Row} from "../shared/index.ts";
export const updates = (row: Row) => card(row, date(row.item!.date));
