import { card, date } from "../shared/index.js";
export const summary = (row) => card(row, date(row.item.date));
