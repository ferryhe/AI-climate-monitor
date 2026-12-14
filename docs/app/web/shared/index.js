export const $ = (selector) => document.querySelector(selector);
export function el(tag, text = "", cls = "") {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = cls;
    return node;
}
export function link(label, url) {
    const a = el("a", label);
    a.href = url;
    return a;
}
export const country = (code) => code === "ZZ" ? "Global / Unclassified" :
    new Intl.DisplayNames("en", { type: "region" }).of(code) || code;
export function date(key) {
    const month = key.length === 7;
    return new Intl.DateTimeFormat("en-GB", {
        timeZone: "UTC", day: month ? undefined : "numeric", month: month ? "long" : "short", year: "numeric"
    }).format(new Date(month ? key + "-01" : key));
}
export function card(row, label) {
    const { source, item, reason } = row;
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
    if (item?.kind === "updates" && !reason) {
        const details = el("details", "", "description");
        details.append(el("summary", "Details"), el("p", item.text));
        body.append(details);
    }
    else if (item)
        body.append(el("p", reason ?? item.text));
    const publisher = el("div", "", "publisher");
    publisher.append(link(item ? source.name : "Visit source ↗", source.url));
    if (item?.page)
        publisher.append(el("span", "Report page " + item.page));
    article.append(meta, body, publisher);
    return article;
}
