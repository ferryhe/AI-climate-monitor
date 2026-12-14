import { card, date } from "../shared/index.js";
export function insight(row) {
    const item = row.item;
    return card(row, (item.kind === "events" ? "Date to watch · " : "Report · ") + date(item.date));
}
