// Shared by the public explorer and the offline report archive.
export function evidenceUrls(urls) {
    const unique = new Map();
    for (const value of urls) {
        const url = value.trim();
        if (!/^https?:\/\//i.test(url) || !URL.canParse(url))
            continue;
        const parsed = new URL(url);
        if (parsed.username || parsed.password || unique.has(parsed.href))
            continue;
        unique.set(parsed.href, url);
    }
    return [...unique.values()];
}
export function recordDetails(body, text, urls) {
    function fold(label, cls) {
        const box = document.createElement("details"), heading = document.createElement("summary");
        box.className = cls;
        heading.textContent = label;
        box.append(heading);
        body.append(box);
        return box;
    }
    if (text) {
        const description = document.createElement("p");
        description.textContent = text;
        fold("Details", "description").append(description);
    }
    const links = evidenceUrls(urls);
    if (!links.length)
        return;
    const evidence = fold("Source evidence", "evidence");
    for (const url of links) {
        const link = document.createElement("a");
        link.href = url;
        link.textContent = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        evidence.append(link);
    }
}
