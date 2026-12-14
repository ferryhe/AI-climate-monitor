import type { Item, Source } from "../../contracts/index.ts";
export const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  return node;
}
export function link(label: string, url: string) {
  const a = el("a", label);
  a.href = url;
  return a;
}
export const country = (code: string) => code === "ZZ" ? "Global / Unclassified" :
  new Intl.DisplayNames("en", {type:"region"}).of(code) || code;
export function date(key: string) {
  const month = key.length === 7;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC", day: month ? undefined : "numeric", month: month ? "long" : "short", year: "numeric"
  }).format(new Date(month ? key + "-01" : key));
}
export type Row = { source: Source; item?: Item; reason?: string };
export function card(row: Row, label: string) {
  const {source, item, reason} = row;
  const article = el("article");
  const meta = el("div", label, "meta");
  meta.append(el("span", country(source.country)));
  const body = el("div");
  const heading = el("h3");
  const original = link((item?.title ?? source.name) + " ↗", item?.url ?? source.url);
  original.target = "_blank";
  original.rel = "noopener noreferrer";
  heading.append(original);
  body.append(heading);
  if (item?.kind==="updates" && !reason) {
    const details=el("details","","description");
    details.append(el("summary","Details"),el("p",item.text));
    body.append(details);
  } else if (item) body.append(el("p", reason ?? item.text));
  const publisher = el("div", "", "publisher");
  publisher.append(link(item ? source.name : "Visit source ↗", source.url));
  if (item?.page) publisher.append(el("span", "Report page " + item.page));
  article.append(meta, body, publisher);
  return article;
}
