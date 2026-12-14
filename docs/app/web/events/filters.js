export function localDay(now = new Date()) {
    return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, "0")).join("-");
}
export function inPeriod(item, period, today) {
    if (period === "all")
        return true;
    const closed = /\b(SUPERSEDED|EXPIRED)\b/i.test(item.dateLabel ?? "");
    if (period === "uncertain")
        return !item.date && !closed;
    if (closed)
        return period === "past";
    if (!item.date)
        return false;
    const past = (item.endDate || item.date) < today;
    return period === "past" ? past : !past;
}
export function calendarFilters(refresh) {
    const period = document.querySelector("#period");
    const type = document.querySelector("#event-type");
    const category = (item) => item.category || "EVENT";
    period.onchange = type.onchange = refresh;
    return {
        period, type,
        reset() { period.value = "upcoming"; type.value = ""; },
        show(active, items, preferred = type.value) {
            period.parentElement.hidden = type.parentElement.hidden = !active;
            if (!active)
                return;
            const types = [...new Set(items.map(category))].sort();
            type.replaceChildren(new Option("All types", ""), ...types.map(t => new Option(t, t)));
            if (types.includes(preferred))
                type.value = preferred;
        },
        predicate() {
            const today = localDay();
            return (item) => (!type.value || type.value === category(item)) && inPeriod(item, period.value, today);
        },
        empty() {
            const message = document.createElement("p");
            message.className = "empty";
            message.textContent = "No matching dates for the selected period. ";
            if (period.value !== "all") {
                const all = document.createElement("button");
                all.textContent = "Show all dates";
                all.onclick = () => { period.value = "all"; refresh(); };
                message.append(all);
            }
            else
                message.append("Try resetting the filters.");
            return message;
        }
    };
}
