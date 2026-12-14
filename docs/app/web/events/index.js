import { card, date } from "../shared/index.js";
export function events(row) {
    const item = row.item;
    return card(row, date(item.date) + (item.endDate ? " – " + date(item.endDate) : ""));
}
