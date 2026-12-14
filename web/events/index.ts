import {card, date, type Row} from "../shared/index.ts";
export function events(row: Row) {
  const item = row.item!;
  const article=card(row, date(item.date) + (item.endDate ? " – " + date(item.endDate) : ""));
  const badge=document.createElement("span");
  badge.textContent=item.category||"EVENT";
  article.querySelector(".meta")!.append(badge);
  return article;
}
