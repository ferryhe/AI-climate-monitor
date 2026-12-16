import "./theme.js";
import { installClimateChat } from "./chat.js";
import { openArchive, packed } from "./archive/load.js";
import { showArchive } from "./archive/view.js";
import { calendarFilters } from "./events/filters.js";
import { summarySections } from "./summary/sections.js";
import { recordDetails } from "./shared/disclosures.js";
const syncChat = installClimateChat();
async function start() {
    const res = await fetch("data/catalog.json");
    if (!res.ok)
        throw Error("Archive unavailable");
    const index = await res.json();
    if (index.version === 1) {
        await (await import("./monthly.js")).startMonthly(index, syncChat);
        return;
    }
    if (index.version !== 2)
        throw Error("Unknown catalog");
    const { data, lazy } = openArchive(index);
    const panel = document.querySelector(".coverage");
    panel.setAttribute("aria-busy", "true");
    const attach = showArchive(data, undefined, undefined, calendarFilters, summarySections, recordDetails, lazy, syncChat);
    // The reader and filters work even if D3 or the geometry fails to load.
    const observer = new IntersectionObserver(records => {
        if (!records.some(r => r.isIntersecting))
            return;
        observer.disconnect();
        void Promise.all([import("./globe/index.js"), packed("data/land.bin")]).then(([globe, geometry]) => {
            attach(globe.mountGlobe, globe.parseCountries(geometry));
        }).catch(() => {
            panel.querySelector(".map-error").hidden = false;
            panel.querySelector(".map-controls").hidden = true;
        }).finally(() => panel.removeAttribute("aria-busy"));
    }, { rootMargin: "300px" });
    observer.observe(panel);
}
void start().catch(() => {
    const error = document.querySelector("#error");
    error.textContent = "Could not load the archive. Reload the page to try again.";
    error.hidden = false;
});
