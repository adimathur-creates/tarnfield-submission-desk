// When the Reader gets a fact wrong, a person can put it right. The old value, the new one, who and why all go on the record,
// and whoever decides must look at the change first. So a correction can never quietly move a file under someone's limit.
const NUMBER = ["insured_value", "year_built", "rewired_year", "founded_year", "stated_total", "claims_stated", "years_covered", "amount"], DATE = ["start_date", "issued_on", "date"], YES_NO = ["sprinklered", "open"];
const ALLOWED = /^(insured|broker|contact|industry|start_date|founded_year|stated_total|claims_stated|locations\.\d+\.(name|state|insured_value|year_built|rewired_year|construction|sprinklered)|claims_history\.(insured|issued_on|years_covered)|claims_history\.claims\.\d+\.(date|kind|amount|open))$/;
const stop = (message) => { throw Object.assign(new Error(message), { status: 400 }); };
const at = (facts, path) => path.split(".").reduce((node, key) => node?.[key], facts);

export function readCorrection(facts, path, typed, guide) {
  if (!ALLOWED.test(path ?? "")) stop("This cannot be corrected here");
  const key = path.split(".").at(-1), parent = path.includes(".") ? at(facts, path.split(".").slice(0, -1).join(".")) : facts, raw = String(typed ?? "").trim();
  if (!parent) stop("This cannot be corrected here");
  if (!raw) stop("Write the right value");
  let to = raw.slice(0, 200);
  if (NUMBER.includes(key)) { to = Number(raw.replace(/[$,\s]/g, "")); if (!Number.isFinite(to) || to < 0) stop("Write a number"); }
  if (key.startsWith("year_built") || key === "rewired_year" || key === "founded_year") if (to < 1700 || to > 2100) stop("Write a four-digit year");
  if (DATE.includes(key) && (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw)))) stop("Write the date as 2027-03-01");
  if (YES_NO.includes(key)) { if (!/^(yes|no)$/i.test(raw)) stop("Write yes or no"); to = /^yes$/i.test(raw); }
  if (key === "state") to = raw.toUpperCase().slice(0, 2);
  if (key === "industry" && !["accept", "refer", "decline"].some((k) => guide.industries[k][raw])) stop("Choose an industry from the list");
  if (key === "construction" && !["frame", "joisted_masonry", "non_combustible", "masonry_nc", "fire_resistive"].includes(raw)) stop("Choose a construction type from the list");
  const from = at(facts, path)?.value ?? null;
  if (from === to) stop("That is already the value");
  return { path, from, to };
}

// If the file is read again and the agent now finds something new, the new reading stands and the old correction no longer applies.
export function applyCorrections(facts, corrections) {
  const fixed = structuredClone(facts), used = [];
  for (const c of corrections) {
    const parts = c.path.split("."), key = parts.pop(), parent = parts.length ? at(fixed, parts.join(".")) : fixed;
    if (!parent || (parent[key]?.value ?? null) !== c.from) continue;
    parent[key] = { ...parent[key], value: c.to, corrected_by: c.person };
    used.push(c);
  }
  return { facts: fixed, used };
}
