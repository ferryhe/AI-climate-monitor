// Keep original headings and report order. A numbered development belongs
// to the preceding section even if search only matched the item body.
export function summarySections(rows, describe, matches, render, searching) {
    const result = document.createDocumentFragment();
    const disclosure = (label, level, open = false) => {
        const box = document.createElement("details"), title = document.createElement("summary");
        title.textContent = label;
        box.className = level;
        box.open = open;
        box.append(title);
        return box;
    };
    let group;
    for (const row of rows) {
        const { title, overview, development, section } = describe(row);
        const hit = matches(row);
        if (overview) {
            if (hit) {
                const top = disclosure("Executive Summary", "chapter lead", true);
                top.append(render(row));
                result.append(top);
            }
            group = undefined;
            continue;
        }
        if (!development) {
            group = disclosure(section || title, "chapter", searching);
            if (hit) {
                group.append(render(row));
                result.append(group);
            }
            continue;
        }
        if (!hit)
            continue;
        if (!group || section && section !== group.firstElementChild.textContent) {
            group = disclosure(section || "Most significant developments", "chapter", searching);
        }
        if (!group.parentNode)
            result.append(group);
        const child = disclosure(title, "development", searching && hit);
        child.append(render(row));
        group.append(child);
    }
    return result;
}
