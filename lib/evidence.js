// Catches made-up facts. Every value the Reader gives must really appear on the line it points to.
const WORDS = { true: ["yes", "open"], false: ["no", "closed"], frame: ["wood frame"], joisted_masonry: ["brick walls, wood roof"], non_combustible: ["steel, non-combustible"], masonry_nc: ["masonry, steel roof"], fire_resistive: ["fire resistive"] };
const tidy = (s) => String(s).toLowerCase().replace(/[$,]/g, "").trim();

// Brokers write dates their own way. 2026-09-29 may appear as 09/29/2026, 9/29/2026 or September 29, 2026.
const waysToWrite = (value) => {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!d) return [value];
  const [, y, m, day] = d, month = new Date(`${value}T00:00:00Z`).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  return [value, `${m}/${day}/${y}`, `${+m}/${+day}/${y}`, `${month} ${+day}, ${y}`, `${+day} ${month} ${y}`];
};

// The industry and the short name of a loss are judgements, not copied values, so they only need a real line to point to.
const JUDGED = new Set(["industry", "what"]);

export function checkEvidence(facts, docs, trail = "") {
  const problems = [];
  for (const [key, item] of Object.entries(facts ?? {})) {
    const where = trail ? `${trail}.${key}` : key;
    if (!item || typeof item !== "object") continue;
    if (!("value" in item)) { problems.push(...checkEvidence(item, docs, where)); continue; }
    if (item.value === null) continue; // an honest "not found"
    const line = docs[item.doc]?.[item.line - 1];
    if (!line) { problems.push(`${where}: points to a line that does not exist`); continue; }
    if (JUDGED.has(key)) continue;
    const options = (WORDS[item.value] ?? waysToWrite(item.value)).map(tidy);
    const cells = tidy(line);
    if (!options.some((o) => new RegExp(`(^|[^a-z0-9.])${o.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(cells)))
      problems.push(`${where}: "${item.value}" is not on ${item.doc} line ${item.line}`);
  }
  return problems;
}
