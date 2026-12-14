import {card, date, type Row} from "../shared/index.ts";
export function events(row: Row) {
  const item = row.item!;
  return card(row, date(item.date) + (item.endDate ? " – " + date(item.endDate) : ""));
}
