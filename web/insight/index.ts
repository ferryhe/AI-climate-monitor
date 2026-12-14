import {card, date, type Row} from "../shared/index.ts";
export function insight(row: Row) {
  const item = row.item!;
  return card(row, (item.kind === "events" ? "Date to watch · " : "Report · ") + date(item.date));
}
