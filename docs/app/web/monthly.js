import { validateCatalog, validateEdition } from "../contracts/index.js";
import { loadCountries, mountGlobe } from "./globe/index.js";
import { counts, matches, rowsFor, titles } from "./explorer/index.js";
import { $, country, date, el, link } from "./shared/index.js";
import { updates } from "./updates/index.js";
import { summary } from "./summary/index.js";
import { events } from "./events/index.js";
import { calendarFilters } from "./events/filters.js";
import { summarySections } from "./summary/sections.js";
import { insight } from "./insight/index.js";
import { sources } from "./sources/index.js";
const renderers = { updates, summary, events, insight, sources };
const captions = {
    updates: "Research and climate indicators by publisher location.",
    summary: "Key findings and implications for actuarial work.",
    events: "Meetings, deadlines and releases by publisher location, in date order.",
    insight: "Dates to watch and reports to read, selected from this edition.",
    sources: "Explore registered publishers across the archive."
};
const month = $("#month");
const source = $("#source");
const region = $("#country");
const query = $("#query");
const reset = $("#reset");
const pdf = $("#download");
const pageSize = 15;
const calendar = calendarFilters(filter);
let initialType = "";
let catalog;
let edition;
let globe;
let view = "updates";
let page = 1;
let request = 0;
const change = (select, value) => {
    select.value = value;
    if (select.selectedIndex < 0)
        select.value = "";
};
function selectCountry(code) {
    if (![...region.options].some(o => o.value === code))
        return;
    change(region, region.value === code ? "" : code);
    globe?.focus(region.value, "");
    filter();
}
function selectSource(id) {
    source.value = id === source.value ? "" : id;
    filter();
}
function updateUrl() {
    const url = new URL(location.href);
    url.search = "";
    if (view === "events") {
        if (calendar.period.value !== "upcoming")
            url.searchParams.set("period", calendar.period.value);
        if (calendar.type.value)
            url.searchParams.set("type", calendar.type.value);
    }
    for (const [name, value] of Object.entries({ month: month.value, source: source.value, country: region.value, q: query.value }))
        if (value)
            url.searchParams.set(name, value);
    url.hash = view;
    history.replaceState(null, "", url);
}
function filter() {
    page = 1;
    draw();
}
function pickLink(id) {
    source.value = id;
    query.value = "";
    const first = edition.items.find(i => i.sourceId === id);
    if (first)
        location.hash = first.kind;
    else
        filter();
}
function draw() {
    if (!edition || month.value !== edition.month)
        return;
    updateUrl();
    const name = titles[view];
    document.title = name + " · AI Climate Monitor";
    $("nav").replaceChildren(...Object.entries(titles).map(([key, label]) => {
        const a = link(label, "#" + key);
        if (key === view)
            a.setAttribute("aria-current", "page");
        return a;
    }));
    $("#subtitle").textContent = captions[view];
    const all = rowsFor(view, edition, catalog.sources);
    calendar.show(view === "events", all.map(row => row.item));
    const include = calendar.predicate();
    const scoped = view === "events" ? all.filter(row => include(row.item)) : all;
    const coverage = matches(scoped, query.value, source.value, "");
    const hits = matches(coverage, "", "", region.value);
    const byCountry = counts(coverage, "country");
    const publishers = counts(hits, "id");
    const metrics = [["Sources", publishers.size], ["Locations", counts(hits, "country").size],
        [{ updates: "Updates", summary: "Findings", events: "Dates", insight: "Selections", sources: "Editions" }[view],
            view === "sources" ? catalog.months.length : hits.length]];
    $("#metrics").replaceChildren(...metrics.map(([label, n]) => {
        const div = el("div");
        div.append(el("dt", label), el("dd", String(n)));
        return div;
    }));
    $("#map-count").textContent = region.value ? country(region.value) : "All locations";
    globe?.setCoverage(new Map([...byCountry].filter(([k]) => k !== "ZZ")), region.value);
    $("#locations").replaceChildren(...[...byCountry].slice(0, 4).map(([code, n]) => {
        const b = el("button", country(code));
        b.append(el("b", String(n)));
        b.setAttribute("aria-pressed", String(region.value === code));
        b.onclick = () => selectCountry(code);
        return b;
    }));
    $("#matched").textContent = String(publishers.size);
    const byId = new Map(catalog.sources.map(s => [s.id, s]));
    $("#publishers").replaceChildren(...[...publishers].slice(0, 5).map(([id, n]) => {
        const s = byId.get(id);
        const b = el("button", s.name);
        b.setAttribute("aria-pressed", String(id === source.value));
        b.append(el("small", country(s.country) + " · " + n + (n === 1 ? " match" : " matches")));
        b.onclick = () => selectSource(id);
        return b;
    }));
    if (!publishers.size)
        $("#publishers").append(el("p", "No matches"));
    $("#heading").textContent = name;
    const size = view === "summary" || view === "insight" ? Math.max(1, hits.length) : pageSize;
    const max = Math.max(1, Math.ceil(hits.length / size));
    page = Math.min(page, max);
    $("#count").textContent = hits.length + " of " + all.length + " · " +
        (view === "sources" ? "All editions" : date(edition.month));
    const results = $("#rows");
    results.replaceChildren();
    if (!hits.length)
        results.append(view === "events" ? calendar.empty() :
            el("p", all.length ? "No matches. Reset the filters or choose another month." : "No entries in this edition.", "empty"));
    else if (view === "summary") {
        results.append(summarySections(all, row => {
            const item = row.item, section = item.section;
            const overview = section === "overview" || (!section && row === all[0]);
            return { title: item.title, overview, development: !overview, section };
        }, row => hits.includes(row), summary, !!query.value.trim()));
    }
    else if (view === "insight") {
        if (edition.introduction)
            results.append(el("p", edition.introduction, "edition-note"));
        for (const [key, label] of [["events", "Dates to watch"], ["updates", "Major updates"]]) {
            const group = hits.filter(row => (row.item.kind === "events" ? "events" : "updates") === key);
            if (group.length)
                results.append(el("h3", label, "section-label"), ...group.map(insight));
        }
    }
    else
        results.append(...hits.slice((page - 1) * size, page * size).map(row => renderers[view](row, pickLink)));
    $("#pages").replaceChildren();
    if (max > 1) {
        const turn = (step) => {
            const b = el("button", step < 0 ? "← Previous" : "Next →");
            b.disabled = page + step < 1 || page + step > max;
            b.onclick = () => { page += step; draw(); $("#results").focus(); };
            return b;
        };
        $("#pages").append(turn(-1), el("span", page + " / " + max), turn(1));
    }
    reset.disabled = !(query.value || source.value || region.value ||
        view === "events" && (calendar.period.value !== "upcoming" || calendar.type.value));
}
async function json(path) {
    const response = await fetch("data/" + path + ".json");
    if (!response.ok)
        throw Error("Archive unavailable");
    return response.json();
}
function fail() {
    $("#error").textContent = "Could not load this edition. Try another month or reload the archive.";
    $("#error").hidden = false;
}
async function load() {
    const seq = ++request;
    $("#error").hidden = true;
    $(".report").hidden = true;
    $("#results").hidden = true;
    $(".coverage").hidden = $(".matching").hidden = true;
    $("#locations").replaceChildren();
    $("#metrics").replaceChildren();
    try {
        const data = await json("months/" + month.value);
        if (seq !== request)
            return;
        validateEdition(data, catalog.sources);
        if (data.month !== month.value)
            throw Error("Edition mismatch");
        edition = data;
        calendar.show(view === "events", edition.items.filter(i => i.kind === "events"), initialType || calendar.type.value);
        initialType = "";
        $("#edition").textContent = date(edition.month);
        $("#sample").textContent = edition.sample ? "Sample edition" : "Monthly edition";
        pdf.querySelector("span").textContent = edition.reportUrl ? "Download PDF" : "Not provided";
        if (edition.reportUrl) {
            pdf.href = edition.reportUrl;
            pdf.download = "AI-Climate-Monitor-" + edition.month + ".pdf";
            pdf.removeAttribute("aria-disabled");
        }
        else {
            pdf.removeAttribute("href");
            pdf.removeAttribute("download");
            pdf.setAttribute("aria-disabled", "true");
        }
        $(".report").hidden = $("#results").hidden = $(".coverage").hidden = $(".matching").hidden = false;
        filter();
    }
    catch {
        if (seq === request)
            fail();
    }
}
function route() {
    const key = location.hash.slice(1);
    if (key === "results")
        return;
    if (view === "events" && key !== "events" && key !== "dates")
        calendar.reset();
    view = Object.hasOwn(titles, key) ? key : key === "dates" ? "events" : "updates";
    filter();
}
export async function startMonthly(data, onEditionChange) {
    validateCatalog(data);
    catalog = data;
    const params = new URLSearchParams(location.search);
    const period = params.get("period") || "";
    if ([...calendar.period.options].some(o => o.value === period))
        calendar.period.value = period;
    initialType = params.get("type") || "";
    for (const m of data.months.sort().reverse())
        month.add(new Option(date(m), m));
    if (data.months.includes(params.get("month") || ""))
        month.value = params.get("month");
    source.add(new Option("All sources", ""));
    for (const s of [...data.sources].sort((a, b) => a.name.localeCompare(b.name)))
        source.add(new Option(s.name, s.id));
    region.add(new Option("All locations", ""));
    for (const code of [...new Set(data.sources.map(s => s.country))].sort((a, b) => country(a).localeCompare(country(b)))) {
        region.add(new Option(country(code), code));
    }
    change(source, params.get("source") || "");
    change(region, params.get("country") || "");
    query.value = (params.get("q") || "").slice(0, 150);
    month.onchange = () => { onEditionChange(); void load(); };
    source.onchange = filter;
    region.onchange = () => { globe?.focus(region.value, ""); filter(); };
    query.oninput = filter;
    reset.onclick = () => { source.value = region.value = query.value = ""; calendar.reset(); globe?.focus("", ""); filter(); };
    window.addEventListener("hashchange", route);
    route();
    void loadCountries().then(features => {
        globe = mountGlobe(document.querySelector("#globe"), features, country, selectCountry);
        if (region.value)
            globe.focus(region.value, "");
        draw();
    }).catch(() => { $(".map-error").hidden = false; $("#globe").hidden = true; $(".map-controls").hidden = true; });
    await load();
}
