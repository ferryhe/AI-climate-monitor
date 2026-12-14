import { card, date } from "../shared/index.js";
export const updates = (row) => card(row, date(row.item.date));
