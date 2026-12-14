import {card, el, type Row} from "../shared/index.ts";
export function sources(row: Row, choose: (id: string) => void) {
  const article = card(row, row.source.id.toUpperCase());
  const button = el("button", "Filter by this source →");
  button.onclick = () => choose(row.source.id);
  article.lastElementChild!.append(button);
  return article;
}
