// The offline file injects local records and geometry. Pages supplies lazy
// readers so the initial list never waits for the globe or another section.
export function showArchive(data, map, boundaries, createCalendar, sections, details, lazy, onEditionChange) {
    const titles = { updates: "Updates", summary: "Executive Summary", dates: "Dates", insight: "AI Insight", sources: "Sources" };
    const $ = (id) => document.getElementById(id);
    const make = (tag, text = "", cls = "") => {
        const n = document.createElement(tag);
        n.textContent = text;
        n.className = cls;
        return n;
    };
    const button = (label, click, active = false) => {
        const b = make("button", label);
        b.onclick = click;
        b.setAttribute("aria-pressed", String(active));
        return b;
    };
    const a = (text, href) => {
        const link = make("a", text);
        link.href = href;
        return link;
    };
    const names = new Intl.DisplayNames("en", { type: "region" });
    const country = (id) => id === "ZZ" ? "Global / Unclassified" : names.of(id) ?? id;
    const month = (s) => new Date(s + "-01").toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
    const issues = data.issues.toReversed();
    const byId = new Map(issues.map(d => [d.issue, d]));
    const mode = make("select"), modeLabel = make("label", "AI Insight source", "insight-source");
    mode.add(new Option("Imported summary", "imported"));
    mode.add(new Option("Auto-generated", "generated"));
    modeLabel.append(mode);
    modeLabel.hidden = true;
    $("query").parentElement.before(modeLabel);
    const companionFor = (id) => mode.value === "imported" ? data.companions?.find(c => c.issue === id) : undefined;
    const briefFor = (id) => companionFor(id) ?? data.briefings?.find(b => b.issue === id);
    const calendar = createCalendar(filter);
    const issue = $("month"), source = $("source");
    const region = $("country"), q = $("query");
    const dateTools = make("div", "", "date-tools panel"), switcher = make("div", "", "date-switch"), buckets = make("div", "", "date-buckets");
    const status = make("select"), statusLabel = make("label", "Status");
    statusLabel.append(status);
    dateTools.hidden = statusLabel.hidden = true;
    dateTools.append(switcher, buckets);
    document.querySelector(".explorer").before(dateTools);
    calendar.type.parentElement.before(statusLabel);
    const dateModes = ["Curated", "Original"];
    const sectionsByName = { upcoming: "Upcoming", watch: "Watchlist", history: "History", all: "All dates" };
    let curated = true, bucket = "upcoming";
    const saved = new Map();
    const controls = [issue, calendar.period, calendar.type, status, q, source, region];
    for (const [i, name] of dateModes.entries())
        switcher.append(button(name, async () => {
            if (curated === (i === 0))
                return;
            saved.set(curated, controls.map(c => c.value));
            curated = i === 0;
            const state = saved.get(curated) ?? ["", "upcoming", "", "", "", "", ""];
            issue.value = state[0];
            await rebuild();
            controls.forEach((c, j) => c.value = state[j]);
            globe?.focus(region.value, "");
            filter();
        }));
    for (const [key, name] of Object.entries(sectionsByName)) {
        const b = button(name, () => {
            if (key !== "all" && status.value && !rows.some(r => r.entry.section === key && r.entry.status === status.value))
                status.value = "";
            bucket = key;
            filter();
        });
        b.dataset.period = key;
        b.append(make("b"));
        buckets.append(b);
    }
    status.onchange = () => {
        if (status.value && bucket !== "all")
            bucket = rows.find(r => r.entry.status === status.value)?.entry.section ?? bucket;
        filter();
    };
    const report = (entry) => byId.get(entry.issue);
    const original = (entry) => {
        const d = report(entry), label = d.label + " · p. " + entry.page + (entry.endPage !== entry.page ? "–" + entry.endPage : "");
        return d.pdf ? a(label, d.pdf + "#page=" + entry.page) : make("small", label);
    };
    issue.add(new Option("All reports", ""));
    for (const d of issues)
        issue.add(new Option(d.label + " · " + month(d.month), d.issue));
    let view = "updates", page = 1;
    let rows = [];
    const nav = document.querySelector("nav");
    for (const [key, title] of Object.entries(titles))
        nav.append(a(title, "#" + key));
    function select(code) {
        if (![...region.options].some(o => o.value === code))
            return;
        region.value = code === region.value ? "" : code;
        globe?.focus(region.value, "");
        filter();
    }
    let globe;
    let coverage = new Map();
    function attachGlobe(mount, geo) {
        globe = mount(document.querySelector("#globe"), geo, country, select);
        globe.setCoverage(coverage, region.value);
        if (region.value)
            globe.focus(region.value, "");
    }
    if (map && boundaries)
        attachGlobe(map, boundaries);
    const pick = (name) => { source.value = name === source.value ? "" : name; filter(); };
    function counts(list, key) {
        const result = new Map();
        for (const { entry } of list)
            result.set(entry[key], (result.get(entry[key]) ?? 0) + 1);
        return new Map([...result].sort(([a, x], [b, y]) => y - x || a.localeCompare(b)));
    }
    const numbered = (e) => e.number ? e.number + ". " + e.title : e.title;
    function showRecord({ entry: e, versions, reason }) {
        const article = make("article");
        const left = make("div", e.dateLabel || month(report(e).month), "meta");
        if (e.windows && e.date) {
            left.textContent = e.date.slice(0, 4) + " · " + e.windows.length + " separate windows";
            for (const range of e.windows)
                left.append(make("span", range));
        }
        const body = make("div"), right = make("div", "", "publisher");
        const summary = e.kind === "summary";
        if (summary) {
            if (e.ref === "overview")
                article.className = "overview";
            left.append(make("span", report(e).label));
        }
        else {
            left.append(make("span", (e.review ? "Source · " : "") + country(e.country)));
            if (e.category)
                left.append(make("span", e.category, "badge"));
            if (/SUPERSEDED|EXPIRED/.test(e.dateLabel))
                article.className = "withdrawn";
        }
        const publication = e.review?.status === "Published" && e.review.updates?.[0];
        const reviewedLink = e.review?.url || (publication ? data.links?.[publication]?.url : undefined);
        const evidence = reviewedLink ? { url: reviewedLink, via: "Review source", printed: undefined } : data.links?.[e.issue + "/" + e.ref] ?? (e.urls.length ?
            { url: e.urls[0], via: e.via ?? "Original source", printed: undefined } : undefined);
        if (e.status)
            body.append(make("span", e.status, "date-status " + e.section));
        if (view === "sources")
            body.append(make("h3", e.title));
        else if (!summary) {
            const href = evidence?.url ?? original(e).getAttribute("href");
            const label = evidence?.via ?? (href ? "Report PDF · p. " + e.page : "Source link not provided");
            const h = make("h3");
            if (href) {
                const title = a(e.title + " ↗", href);
                title.target = "_blank";
                title.rel = "noopener noreferrer";
                title.title = label;
                h.append(title);
            }
            else
                h.textContent = e.title;
            body.append(h);
            if (label !== "Original source")
                body.append(make("small", label));
        }
        if (view === "sources")
            details(body, e.text, []);
        else if (view === "updates" || view === "dates") {
            if (e.review?.note)
                body.append(make("p", e.review.note));
            for (const key of e.review?.updates ?? []) {
                const [id, ref] = key.split("/"), d = byId.get(id);
                const update = d.items.find(x => x.ref === ref);
                const open = button("View update · " + d.label + " · " + ref, () => {
                    issue.value = id;
                    pendingUpdate = ref;
                    location.hash = "updates";
                });
                open.title = update.title || open.textContent;
                open.className = "date-update";
                body.append(open);
            }
            const urls = reviewedLink ? [reviewedLink, ...e.urls] : evidence?.printed ?? (e.urls.length ? e.urls : evidence ? [evidence.url] : []);
            details(body, e.review?.note ? "" : e.text, urls);
        }
        else if (summary && e.summaryLinks?.length) {
            for (const [i, part] of e.summaryLinks.entries()) {
                const text = e.text.slice(part.start, e.summaryLinks[i + 1]?.start).trim();
                body.append(make("p", text));
                if (!part.links.length)
                    continue;
                const line = make("small", part.links.length === 1 ? "Source" : "Sources", "summary-links");
                const hosts = part.links.map(l => new URL(l.url).hostname.replace(/^www\./, ""));
                for (const [j, { title, url, related }] of part.links.entries()) {
                    const host = hosts[j], repeated = hosts.indexOf(host) !== hosts.lastIndexOf(host);
                    const label = related ? "Related · " + title : repeated ? host + " [" + (j + 1) + "]" : host;
                    const link = a(label + " ↗", url);
                    link.title = title;
                    link.setAttribute("aria-label", related ? label : label + " — " + title);
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";
                    line.append(" · ", link);
                }
                body.append(line);
            }
        }
        else if (reason || e.text)
            body.append(make("p", reason || e.text));
        if (e.metrics.length) {
            const facts = make("div", "", "facts");
            for (const metric of e.metrics) {
                const column = make("div");
                column.append(make("strong", metric.value), make("small", metric.label));
                facts.append(column);
            }
            body.append(facts);
        }
        if (view === "sources") {
            const selected = issues.filter(d => !issue.value || issue.value === d.issue);
            if (selected.some(d => d.items.some(x => x.kind === "updates" && x.source === e.source)))
                right.append(button("Browse updates", () => { pendingSource = e.source; location.hash = "updates"; }));
            if (data.events.some(g => issue.value ? g.versions.some(x => x.issue === issue.value && x.source === e.source) : g.latest.source === e.source))
                right.append(button("Browse dates", () => { pendingSource = e.source; location.hash = "dates"; }));
        }
        else if (view === "insight") {
            right.append(make("span", e.source));
        }
        else if (!summary) {
            right.append(button(e.source, () => pick(e.source), source.value === e.source));
            if (e.host !== e.source)
                right.append(make("small", e.host));
        }
        right.append(original(e));
        if (versions.length > 1 || e.review) {
            const history = make("details");
            history.append(make("summary", versions.length === 1 ? "Original entry" : versions.length + " reports · view history"));
            for (const v of versions.toReversed()) {
                const part = make("div", "", "version");
                part.append(original(v), make("small", v.dateLabel + " · " + v.host + (e.review ? " · " + v.category : "")), make("strong", v.title), make("p", v.text));
                history.append(part);
            }
            body.append(history);
        }
        article.append(left, body, right);
        return article;
    }
    let sequence = 0, preparing = false;
    function fail(id) {
        if (id !== sequence)
            return;
        $("results").removeAttribute("aria-busy");
        $("error").textContent = "Could not load this section. Reset filters to retry.";
        $("error").hidden = false;
        $("rows").replaceChildren();
        $("pages").replaceChildren();
    }
    function filter() { page = 1; if (!preparing)
        void draw(); }
    function showBriefings(hits) {
        const searching = !!q.value.trim();
        function chapter(title, render, open = searching) {
            const box = make("details", "", "chapter");
            box.append(make("summary", title));
            box.open = open;
            if (open)
                render(box);
            else
                box.addEventListener("toggle", () => render(box), { once: true });
            $("rows").append(box);
        }
        function records(title, list, note) {
            if (!list.length)
                return;
            chapter(title, box => {
                box.append(...list.map(showRecord));
                if (note)
                    box.append(make("p", note, "edition-note"));
            });
        }
        for (const d of issues) {
            const entries = hits.filter(r => r.entry.issue === d.issue);
            if (!entries.length)
                continue;
            const intro = make("div", "", "edition-note");
            const imported = companionFor(d.issue);
            intro.append(make("h3", d.label + " · " + month(d.month)));
            if (imported)
                intro.append(imported.pdf ? a("Imported summary · 2 pages ↗", imported.pdf) : make("small", "Imported summary"));
            else if (data.companions?.length)
                intro.append(make("small", "Generated highlights"));
            intro.append(make("h4", "In brief"), make("p", briefFor(d.issue).introduction));
            $("rows").append(intro);
            if (imported) {
                for (const section of imported.sections) {
                    const list = entries.filter(r => section.entries.some(p => p.ref === r.entry.ref));
                    records(section.title, list, section.note);
                }
                const decisions = imported.decisions?.filter(p => entries.some(r => r.entry.ref === p.ref));
                if (decisions?.length)
                    chapter("What needs a decision · For review", box => {
                        for (const { cells: [date, item, host, action] } of decisions) {
                            const block = make("div", "", "edition-note");
                            block.append(make("small", date + " · " + host), make("h3", item), make("p", action));
                            box.append(block);
                        }
                    });
                if (imported.notice)
                    chapter("Internal use and AI disclaimer", box => box.append(make("p", imported.notice, "edition-note")), false);
                continue;
            }
            for (const [kind, label] of [["events", "Dates to watch"], ["updates", "Major updates"]]) {
                const list = entries.filter(r => r.entry.kind === kind);
                records(label, list);
            }
        }
    }
    async function draw() {
        const id = ++sequence;
        $("error").hidden = true;
        const term = q.value.trim().toLowerCase();
        const exactUpdate = view === "updates" && issue.value && /^u\d+$/.test(term);
        if (lazy && view === "updates" && term && !exactUpdate) {
            try {
                await lazy.search(issue.value);
            }
            catch {
                fail(id);
                return;
            }
            if (id !== sequence)
                return;
        }
        const include = calendar.predicate();
        const edited = view === "dates" && curated;
        const filtered = rows.filter(row => (view !== "dates" || (edited ?
            (!status.value || row.entry.status === status.value) && (!calendar.type.value || row.entry.category === calendar.type.value)
            : include(row.entry))) && (!source.value || row.entry.source === source.value) && (exactUpdate ? row.entry.ref === term : !term ||
            (edited ? [row.entry, ...row.versions] : issue.value ? [row.entry] : row.versions).some((e) => [e.title, e.text, e.source, e.host, e.citation, e.dateLabel, e.category, e.review?.note, e.status,
                e.labels, row.reason, view === "insight" ? briefFor(e.issue)?.introduction : "", ...e.metrics.map(m => m.value + " " + m.label), country(e.country), report(e).label,
                view === "insight" ? companionFor(e.issue)?.decisions?.find(p => p.ref === e.ref)?.cells.join(" ") : "",
                view === "updates" ? lazy?.searchable(e) : ""].join(" ").toLowerCase().includes(term))));
        const byRegion = (r) => !region.value || r.entry.country === region.value;
        if (edited) {
            const selected = filtered.filter(byRegion);
            for (const b of buckets.querySelectorAll("button")) {
                b.setAttribute("aria-pressed", String(b.dataset.period === bucket));
                b.querySelector("b").textContent = String(selected.filter(r => b.dataset.period === "all" || r.entry.section === b.dataset.period).length);
            }
        }
        const matches = edited && bucket !== "all" ? filtered.filter(r => r.entry.section === bucket) : filtered;
        const hits = matches.filter(byRegion);
        if (edited && bucket === "history")
            hits.reverse();
        const places = counts(matches, "country"), publishers = counts(hits, "source");
        coverage = new Map([...places].filter(([k]) => k !== "ZZ"));
        globe?.setCoverage(coverage, region.value);
        $("map-count").textContent = region.value ? country(region.value) : "All locations";
        $("locations").replaceChildren(...[...places].slice(0, 4).map(([key, count]) => {
            const b = button(country(key), () => select(key), region.value === key);
            b.append(make("b", String(count)));
            return b;
        }));
        $("matched").textContent = String(publishers.size);
        $("publishers").replaceChildren(...[...publishers].slice(0, 6).map(([key, count]) => {
            const b = button(key, () => pick(key), source.value === key);
            b.append(make("small", count + (count === 1 ? " match" : " matches")));
            return b;
        }));
        const isText = view === "summary" || view === "insight";
        const metrics = view === "insight" ? [["Dates", hits.filter(r => r.entry.kind === "events").length], ["Updates", hits.filter(r => r.entry.kind === "updates").length]] :
            isText ? [["Key points", hits.filter(r => r.entry.number).length], ["Sections", hits.filter(r => !r.entry.number).length]] :
                [["Sources", publishers.size], ["Locations", new Set(hits.map(r => r.entry.country).filter(c => c !== "ZZ")).size],
                    [view === "dates" ? "Unique dates" : view === "sources" ? "Profiles" : "Updates", hits.length]];
        if (isText)
            metrics.unshift(["Total reports", issues.length], ["Reports shown", new Set(hits.map(r => r.entry.issue)).size]);
        $("metrics").replaceChildren(...metrics.map(([label, n]) => {
            const d = make("div");
            d.append(make("dt", String(label)), make("dd", String(n)));
            return d;
        }));
        $("count").textContent = hits.length + " of " + rows.length +
            (view === "dates" && !issue.value ? " · " + hits.reduce((n, r) => n + r.versions.length, 0) + " original calendar rows" : "") +
            (issue.value ? " · " + byId.get(issue.value).label : " · All reports");
        const size = isText ? Math.max(1, hits.length) : 15;
        const last = Math.max(1, Math.ceil(hits.length / size));
        page = Math.min(last, page);
        const slice = hits.slice((page - 1) * size, page * size);
        if (view === "updates" && lazy) {
            $("results").setAttribute("aria-busy", "true");
            try {
                await lazy.page(slice.map(r => r.entry));
            }
            catch {
                fail(id);
                return;
            }
            if (id !== sequence)
                return;
        }
        $("results").removeAttribute("aria-busy");
        $("rows").replaceChildren();
        if (!hits.length)
            $("rows").append(view === "dates" && !edited ? calendar.empty() : make("p", view === "insight" && !rows.length ? "No highlights have been prepared for this selection." : "No matching records. Try a different report or reset filters.", "empty"));
        else if (view === "summary") {
            $("rows").append(sections(rows, ({ entry: e }) => ({ title: numbered(e), overview: e.ref === "overview", development: !!e.number }), row => hits.includes(row), row => {
                const article = showRecord(row);
                if (!row.entry.text && !row.entry.metrics.length)
                    article.classList.add("section-source");
                return article;
            }, !!term));
        }
        else if (view === "insight")
            showBriefings(hits);
        else
            $("rows").append(...slice.map(showRecord));
        $("pages").replaceChildren();
        if (last > 1) {
            const turn = (step) => {
                const b = button(step < 0 ? "← Previous" : "Next →", () => { page += step; draw(); $("results").focus(); });
                b.disabled = page + step < 1 || page + step > last;
                return b;
            };
            $("pages").append(turn(-1), make("span", page + " / " + last), turn(1));
        }
    }
    async function rebuild() {
        const id = ++sequence;
        preparing = true;
        issue.options[0].hidden = issue.options[0].disabled = view === "summary";
        if (view === "summary" && !issue.value)
            issue.value = issues[0].issue;
        onEditionChange?.();
        const selected = issue.value ? [byId.get(issue.value)] : issues;
        modeLabel.hidden = dateTools.hidden = statusLabel.hidden = true;
        const current = selected[0];
        const text = view === "summary" || view === "insight";
        document.body.dataset.view = view;
        document.body.classList.toggle("reading", text);
        document.title = titles[view] + " · AI Climate Monitor";
        nav.querySelectorAll("a").forEach(n => {
            if (n.hash === "#" + view)
                n.setAttribute("aria-current", "page");
            else
                n.removeAttribute("aria-current");
        });
        $("heading").textContent = titles[view];
        $("subtitle").textContent = {
            updates: "Climate research and policy updates by publisher location.",
            dates: "One entry per event or deadline. Expand its history to compare reports.",
            summary: "Read the overview or open a section to explore the full report summary.",
            insight: "Selected dates and updates as of each report. Follow a title to its source.",
            sources: "Publishers and calendar hosts across the selected reports."
        }[view];
        $("edition").textContent = current.label;
        $("sample").textContent = month(current.month) + (lazy ? "" : " · Private");
        document.querySelector(".report h3").textContent = issue.value ? "Selected report" : "Latest report";
        const link = $("download");
        if (current.pdf) {
            link.href = current.pdf;
            link.download = "";
            link.removeAttribute("aria-disabled");
            link.querySelector("span").textContent = "Download PDF";
        }
        else {
            link.removeAttribute("href");
            link.removeAttribute("download");
            link.setAttribute("aria-disabled", "true");
            link.setAttribute("aria-label", "PDF not provided");
            link.querySelector("span").textContent = "Not provided";
        }
        if (lazy) {
            $("results").setAttribute("aria-busy", "true");
            $("pages").replaceChildren();
            $("rows").replaceChildren();
            $("count").textContent = "Loading…";
            try {
                await lazy.prepare(view, current.issue);
            }
            catch {
                fail(id);
                return;
            }
            if (id !== sequence)
                return;
        }
        preparing = false;
        modeLabel.hidden = view !== "insight" || !selected.some(d => data.companions?.some(c => c.issue === d.issue));
        const items = selected.flatMap(d => d.items);
        if (view === "dates") {
            if (!data.curated)
                curated = false;
            dateTools.hidden = !data.curated;
            buckets.hidden = statusLabel.hidden = !curated;
            [...switcher.children].forEach((b, i) => b.setAttribute("aria-pressed", String(curated === (i === 0))));
            if (curated)
                $("subtitle").textContent = "Reviewed " + data.curated.asOf + " · Latest status for each event in the selected reports.";
            const today = calendar.localDay();
            rows = data.events.flatMap(({ latest, versions }) => {
                const entry = issue.value ? versions.find(v => v.issue === issue.value) : latest;
                if (!entry)
                    return [];
                if (curated) {
                    const review = data.curated.entries[latest.issue + "/" + latest.ref];
                    const section = calendar.dateSection(review, today);
                    const status = calendar.dateStatus(review, section);
                    const item = { ...latest, review, section, status, category: review.category,
                        title: review.title ?? latest.title, dateLabel: review.dateLabel ?? latest.dateLabel,
                        date: review.date, endDate: review.endDate, windows: calendar.multipleWindows(review.dateLabel ?? latest.dateLabel)?.windows };
                    return [{ entry: item, versions }];
                }
                const span = entry.date ? undefined : calendar.multipleWindows(entry.dateLabel);
                return [{ entry: span ? { ...entry, ...span } : entry, versions }];
            }).sort((a, b) => dateOrder(a.entry).localeCompare(dateOrder(b.entry)) ||
                a.entry.dateLabel.localeCompare(b.entry.dateLabel) || a.entry.title.localeCompare(b.entry.title));
            if (curated) {
                status.replaceChildren(new Option("All statuses", ""));
                for (const s of [...new Set(rows.map(r => r.entry.status))].sort())
                    status.add(new Option(s, s));
            }
        }
        else if (view === "insight") {
            rows = selected.flatMap(d => {
                const brief = briefFor(d.issue);
                if (!brief)
                    return [];
                const picks = "sections" in brief ? brief.sections.flatMap(s => s.entries) : [...brief.dates, ...brief.updates];
                return picks.map(p => {
                    const entry = data.highlights?.get(d.issue + "/" + p.ref) ?? d.items.find(i => i.ref === p.ref);
                    return { entry, versions: [entry], reason: p.reason };
                });
            });
        }
        else if (view === "sources") {
            const profiles = new Map();
            for (const d of selected) {
                for (const s of d.sources)
                    if (!profiles.has(s.name))
                        profiles.set(s.name, {
                            issue: s.issue, ref: s.ref, page: s.page, endPage: s.page, title: s.original, text: s.text, host: s.original,
                            source: s.name, country: s.country, kind: "updates", dateLabel: "", category: "", labels: "", citation: "",
                            date: undefined, endDate: undefined, number: undefined, urls: [], metrics: []
                        });
                for (const i of d.items)
                    if (i.kind === "events" && !profiles.has(i.source))
                        profiles.set(i.source, {
                            ...i, title: i.host, category: "", dateLabel: "", text: "Calendar host · " + i.title, urls: []
                        });
            }
            rows = [...profiles.values()].sort((a, b) => a.source.localeCompare(b.source)).map(entry => ({ entry, versions: [entry] }));
        }
        else {
            const list = items.filter(i => view === "updates" ? i.kind === "updates" : i.kind === "summary");
            if (view === "updates")
                list.sort((a, b) => (b.date ?? report(b).month).localeCompare(a.date ?? report(a).month));
            rows = list.map(entry => ({ entry, versions: [entry] }));
        }
        calendar.show(view === "dates", rows.map(r => r.entry));
        if (view === "dates" && curated)
            calendar.period.parentElement.hidden = true;
        source.replaceChildren(new Option("All sources", ""));
        region.replaceChildren(new Option("All locations", ""));
        for (const s of [...counts(rows, "source").keys()].sort())
            source.add(new Option(s, s));
        for (const c of [...counts(rows, "country").keys()].sort((a, b) => country(a).localeCompare(country(b))))
            region.add(new Option(country(c), c));
        if (pendingSource) {
            if ([...source.options].some(o => o.value === pendingSource))
                source.value = pendingSource;
            else
                q.value = pendingSource;
            pendingSource = "";
        }
        globe?.focus("", "");
        filter();
    }
    function dateOrder(e) {
        return e.date ?? e.review?.until ?? (e.section === "history" ? "" : "z");
    }
    let pendingSource = "", pendingUpdate = "";
    let lastSelection = "";
    function route() {
        const hash = location.hash.slice(1);
        if (hash === "results")
            return;
        if (view === "summary" || view === "insight")
            issue.value = lastSelection;
        if (hash === "summary" || hash === "insight")
            lastSelection = issue.value;
        if (hash === "insight")
            issue.value = issues[0].issue;
        calendar.reset();
        view = Object.hasOwn(titles, hash) ? hash : hash === "events" ? "dates" : "updates";
        q.value = pendingUpdate;
        pendingUpdate = "";
        rebuild();
        if (q.value)
            $("results").focus();
    }
    let typing;
    mode.onchange = () => { q.value = ""; rebuild(); };
    issue.onchange = rebuild;
    source.onchange = filter;
    q.oninput = () => {
        window.clearTimeout(typing);
        if (lazy && q.value)
            typing = window.setTimeout(filter, 150);
        else
            filter();
    };
    region.onchange = () => { globe?.focus(region.value, ""); filter(); };
    $("reset").onclick = () => {
        calendar.reset();
        if (curated)
            bucket = "upcoming";
        mode.selectedIndex = 0;
        q.value = "";
        issue.value = view === "insight" ? issues[0].issue : "";
        rebuild();
    };
    window.addEventListener("hashchange", route);
    route();
    return attachGlobe;
}
