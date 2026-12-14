import { card, date } from "../shared/index.js";
export function events(row) {
    const item = row.item;
    const article = card(row, date(item.date) + (item.endDate ? " – " + date(item.endDate) : ""));
    const badge = document.createElement("span");
    badge.textContent = item.category || "EVENT";
    article.querySelector(".meta").append(badge);
    return article;
}
