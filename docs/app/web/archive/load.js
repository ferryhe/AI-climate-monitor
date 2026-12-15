export async function packed(path) {
    const response = await fetch(path);
    if (!response.ok || !response.body)
        throw Error("Archive file unavailable");
    const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).json();
}
export function openArchive(index) {
    const issues = index.editions.map(d => ({ ...d, items: [], sources: [] }));
    const data = { issues, events: [] };
    const byId = new Map(issues.map(d => [d.issue, d]));
    const positions = new Map();
    const entries = index.rows.map(([edition, ref, org, date], i) => {
        const [source, country] = index.sources[org];
        const d = issues[edition];
        const item = { issue: d.issue, ref: "u" + ref, source, country, date: date || undefined, kind: "updates", page: 0, endPage: 0,
            title: "", text: "", host: "", dateLabel: "", category: "", metrics: [], urls: [] };
        d.items.push(item);
        positions.set(item, i);
        return item;
    });
    function fill(offset, items) {
        if (items.length !== Math.min(15, entries.length - offset))
            throw Error("Incomplete archive page");
        for (const [i, item] of items.entries()) {
            const e = entries[i + offset];
            if (item.issue !== e.issue || item.ref !== e.ref || e.source !== item.source || item.kind !== "updates")
                throw Error("Archive page does not match the index");
            Object.assign(e, item);
        }
    }
    fill(0, index.first);
    // Deduplicate in-flight reads as well as completed requests. Reject stale
    // or corrupt payloads without caching the failure.
    const cache = new Map();
    function once(key, apply) {
        let pending = cache.get(key);
        if (!pending) {
            const file = index.files[key];
            if (!file || !/^[a-z0-9-]+\.bin$/.test(file))
                throw Error("Missing archive file");
            pending = packed("data/archive/" + file).then(apply).catch(err => { cache.delete(key); throw err; });
            cache.set(key, pending);
        }
        return pending;
    }
    const searchText = [];
    const dates = () => once("dates", groups => {
        data.events = groups.map(versions => ({ versions, latest: versions.at(-1) }));
        for (const row of groups.flat())
            byId.get(row.issue).items.push(row);
    });
    const lazy = {
        async prepare(view, id) {
            if (view === "summary")
                await once("summary-" + id, rows => { byId.get(id).items.push(...rows); });
            if (view === "dates")
                await Promise.all([dates(), index.files.curated &&
                        once("curated", rows => { data.curated = rows; })]);
            if (view === "sources")
                await Promise.all([dates(), once("sources", list => {
                        for (const p of list)
                            byId.get(p.issue).sources.push(p);
                    })]);
            if (view === "insight")
                await once("insight", selection => {
                    data.briefings = selection.briefings;
                    data.companions = selection.companions;
                    data.highlights = new Map(selection.entries.map(x => [x.issue + "/" + x.ref, x]));
                });
        },
        async search(issue) {
            const scope = issue ? [byId.get(issue)] : issues;
            await Promise.all(scope.map(d => once("search-" + d.issue, rows => {
                for (const [i, text] of rows)
                    searchText[i] = text;
            })));
        },
        searchable(entry) { return searchText[positions.get(entry)] ?? ""; },
        async page(items) {
            const pages = new Set(items.map(item => Math.floor(positions.get(item) / 15)));
            pages.delete(0);
            await Promise.all([...pages].map(n => once("page-" + n, rows => fill(n * 15, rows))));
        }
    };
    return { data, lazy };
}
