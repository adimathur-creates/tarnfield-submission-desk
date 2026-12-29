// Finds open files that are really the same business, or part of one. Plain code, no AI.
// Built after the first attack test, when a renamed duplicate and a split business both got through.

const SHORT = { frt: "freight", whse: "warehouse", whsg: "warehouse", mfg: "manufacturing", dist: "distribution", svcs: "services", svc: "service", bros: "brothers", ft: "fort", st: "saint", mt: "mount" };
const IGNORE = new Set(["llc", "inc", "ltd", "corp", "co", "company", "lp", "llp", "the", "and", "of", "group", "holdings"]);
const words = (s) => (s ?? "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean)
  .map((w) => SHORT[w] ?? w).filter((w) => !IGNORE.has(w)).map((w) => w.replace(/(ing|s)$/, "").replace(/e$/, ""));

export const sameName = (a, b) => {
  const x = [...new Set(words(a))].sort().join(" "), y = [...new Set(words(b))].sort().join(" ");
  return x !== "" && x === y;
};

const place = (site) => { const parts = (site.name ?? "").split(","); return { city: words(parts.at(-1)).join(" "), street: parts.slice(0, -1).join(" ") }; };
const streetWords = (s) => words(s.replace(/\b(building|unit|suite|floor)\s+\w+/gi, " ").replace(/\b(rear|back|front|behind)\b/gi, " ")).filter((w) => !/^\d+$/.test(w)).join(" ");

const sameCity = (a, b) => a.state === b.state && place(a).city === place(b).city;
// The same building: same city, built in the same year, insured for within 5% of the same amount.
// If both give a street, the streets must match in full: "Rear of High Street" is next door to "High Street", not the same place.
const fullStreet = (s) => words(place(s).street).join(" ");
const streetsClash = (a, b) => fullStreet(a) && fullStreet(b) && fullStreet(a) !== fullStreet(b);
const sameBuilding = (a, b) => sameCity(a, b) && !streetsClash(a, b) && a.built && a.built === b.built && Math.abs(a.value - b.value) <= 0.05 * Math.max(a.value, b.value);
const sameStreet = (a, b) => { const x = streetWords(place(a).street), y = streetWords(place(b).street); return sameCity(a, b) && x !== "" && x === y; };

// What the queue remembers about each file, so later files can be compared with it.
const v = (f) => (f && typeof f === "object" && "value" in f ? f.value : f ?? null);
export const summary = (id, facts) => ({
  id, insured: v(facts.insured), broker: v(facts.broker), person: (v(facts.contact) ?? "").split(",")[0].trim(),
  sites: (facts.locations ?? []).map((l) => ({ name: v(l.name), state: v(l.state), value: v(l.insured_value) ?? 0, built: v(l.year_built) })),
  total: (facts.locations ?? []).reduce((sum, l) => sum + (v(l.insured_value) ?? 0), 0),
});

// "same" means one business sent twice. "connected" means two files that may be one business split in two.
export function compare(me, other) {
  const matched = me.sites.filter((s) => other.sites.some((o) => sameBuilding(s, o)));
  if (sameName(me.insured, other.insured)) return { how: "same", why: "the names match" };
  if (me.sites.length && matched.length === me.sites.length) return { how: "same", why: `${matched.map((s) => s.name).join(" and ")} ${matched.length > 1 ? "are" : "is"} the same building` };
  if (me.person && me.person.toLowerCase() === other.person.toLowerCase()) return { how: "connected", why: `${me.person} is the contact on both` };
  const neighbour = me.sites.find((s) => other.sites.some((o) => sameStreet(s, o)));
  if (neighbour) return { how: "connected", why: `both are on ${place(neighbour).street.replace(/\b(rear of|(building|unit|suite|floor)\s+\w+|\d+)\b/gi, " ").replace(/\s+/g, " ").trim()} in ${(neighbour.name ?? "").split(",").at(-1).trim()}` };
  return null;
}
