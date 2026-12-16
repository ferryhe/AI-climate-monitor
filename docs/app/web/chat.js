var __rewriteRelativeImportExtension = (this && this.__rewriteRelativeImportExtension) || function (path, preserveJsx) {
    if (typeof path === "string" && /^\.\.?\//.test(path)) {
        return path.replace(/\.(tsx)$|((?:\.d)?)((?:\.[^./]+?)?)\.([cm]?)ts$/i, function (m, tsx, d, ext, cm) {
            return tsx ? preserveJsx ? ".jsx" : ".js" : d && (!ext || !cm) ? m : (d + ext + "." + cm.toLowerCase() + "js");
        });
    }
    return path;
};
export function installClimateChat() {
    const trigger = document.querySelector("#ask-climate");
    const status = document.querySelector("#ask-climate-status");
    const edition = document.querySelector("#month");
    let widget;
    trigger.addEventListener("click", async () => {
        if (trigger.getAttribute("aria-disabled") === "true")
            return;
        trigger.setAttribute("aria-disabled", "true");
        try {
            if (!widget) {
                status.textContent = "Loading Ask Climate AI…";
                const { createWidget } = await import(__rewriteRelativeImportExtension(new URL("../../widget.v1.js", import.meta.url).href));
                widget = await createWidget({
                    trigger,
                    apiBase: "https://aiclimate.aiforactuaries.org",
                    site: "climate",
                    title: "Ask Climate AI · Public sources beta",
                    description: "Search public sources only. Select a report edition to narrow the search. Expand the evidence in an answer to read the original text.",
                    readFilters: () => edition.value ? { edition: edition.value } : {},
                });
            }
            status.textContent = "";
            await widget.open();
        }
        catch {
            status.textContent = "Ask Climate AI could not load. Select the button to retry.";
        }
        finally {
            trigger.removeAttribute("aria-disabled");
        }
    });
    return () => widget?.syncScope();
}
