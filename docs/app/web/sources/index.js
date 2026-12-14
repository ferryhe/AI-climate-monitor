import { card, el } from "../shared/index.js";
export function sources(row, choose) {
    const article = card(row, row.source.id.toUpperCase());
    const button = el("button", "Filter by this source →");
    button.onclick = () => choose(row.source.id);
    article.lastElementChild.append(button);
    return article;
}
