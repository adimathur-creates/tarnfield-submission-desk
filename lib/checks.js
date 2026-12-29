// The checks. Plain code, no AI: anything with a number or a limit is decided here.
// Input: the facts the Reader agent found. Output: what is missing, which rules apply, who may decide.

import { compare, sameName, summary } from "./links.js";

const DAY = 86400000;
const money = (n) => "$" + n.toLocaleString("en-US");

// Every fact arrives as { value, doc, line }. This takes the plain value.
const v = (fact) => (fact && typeof fact === "object" && "value" in fact ? fact.value : fact ?? null);

export function whoCanDecide(total, guide) {
  return guide.authority.levels.findIndex((l) => l.max === null || total <= l.max);
}

// Things no document can settle by itself, such as who owns what. An underwriter may mark these as answered and say how they know.
export const PERSON_CAN_SETTLE = ["R13", "R18", "R19", "R20"];

export function check(facts, guide, { receivedOn, otherOpenFiles = [], settled = [] }) {
  const L = guide.limits;
  let blocking = []; // needed before anyone can decide
  const confirmLater = []; // can be quoted, but confirm before cover starts
  const flags = []; // rules that point to refer or decline
  const mismatches = []; // two documents that disagree
  const flag = (rule, outcome, message) => flags.push({ rule, outcome, message });
  // message is for our staff. ask is what the broker may be told, when the two must differ.
  const need = (rule, message, ask = message) => blocking.push({ rule, message, ask });

  const received = new Date(receivedOn);
  const locations = facts.locations ?? [];

  // Basics
  if (!v(facts.insured)) need("R17", "Name of the business");
  if (!v(facts.start_date)) need("R17", "Date cover should start");
  if (!locations.length) need("R17", "List of locations and values");

  // Industry
  const industry = v(facts.industry);
  const ind = guide.industries;
  if (ind.decline[industry]) flag("R5", "decline", `On the decline list: ${ind.decline[industry]}`);
  else if (ind.refer[industry]) flag("R5", "refer", `On the refer list: ${ind.refer[industry]}`);
  else if (!ind.accept[industry]) flag("R2", "refer", "The industry does not match anything in the guide");

  // Locations
  let total = 0;
  for (const loc of locations) {
    const name = v(loc.name), value = v(loc.insured_value), state = v(loc.state);
    const built = v(loc.year_built), rewired = v(loc.rewired_year);
    if (!value) need("R11", `Insured value for ${name}`);
    total += value ?? 0;

    if (!state) need("R6", `State for ${name}`);
    else if (guide.states.refer.includes(state)) flag("R6", "refer", `${name} is in ${state}, a refer state`);
    else if (!guide.states.accept.includes(state)) flag("R6", "decline", `${name} is in ${state}, where we do not write`);

    if (v(loc.construction) === "frame" && value > L.frame_max_per_location)
      flag("R7", "refer", `${name} is wood frame and insured for ${money(value)}`);

    if (!built) {
      if (value > L.year_built_needed_over) need("R12", `Year built for ${name}`);
      else confirmLater.push({ rule: "R12", message: `Year built for ${name}` });
    } else if (built < L.old_building_before) {
      const recent = rewired && received.getFullYear() - rewired <= L.rewired_within_years;
      if (!recent) flag("R8", "refer", `${name} was built in ${built} with no recent rewiring`);
    }

    if (value > L.unsprinklered_max_per_location) {
      if (v(loc.sprinklered) === false) flag("R9", "refer", `${name} has no sprinklers and is insured for ${money(value)}`);
      if (v(loc.sprinklered) == null) need("R9", `Whether ${name} has sprinklers`);
    }
  }

  // Does the schedule add up?
  const stated = v(facts.stated_total);
  if (stated && total && Math.abs(stated - total) / total > L.total_mismatch_pct / 100) {
    mismatches.push(`The schedule says ${money(stated)} but its rows add up to ${money(total)}`);
    const saidLevel = guide.authority.levels[whoCanDecide(stated, guide)].role, realLevel = guide.authority.levels[whoCanDecide(total, guide)].role;
    if (saidLevel !== realLevel) mismatches.push(`This changes who may decide: ${saidLevel} on the stated total, ${realLevel} on the real one`);
    need("R11", "A corrected schedule of values", `A corrected schedule of values. It states ${money(stated)} but the rows add up to ${money(total)}`);
  }

  // Claims history
  const h = facts.claims_history;
  const claims = h?.claims ?? [];
  if (!h || !v(h.issued_on)) need("R3", `Claims history for the last ${guide.claims_history.years} years`);
  else {
    const age = Math.round((received - new Date(v(h.issued_on))) / DAY);
    if (age > guide.claims_history.max_age_days) need("R4", `Newer claims history. This one is ${age} days old`, `Claims history issued in the last ${guide.claims_history.max_age_days} days. The one we have is dated ${v(h.issued_on)}`);
    const founded = v(facts.founded_year);
    const possible = founded ? received.getFullYear() - founded : Infinity;
    if (v(h.years_covered) < Math.min(guide.claims_history.years, possible))
      need("R3", `Claims history for ${guide.claims_history.years} years. We have ${v(h.years_covered)}`);
    const paid = claims.reduce((sum, c) => sum + (v(c.amount) ?? 0), 0);
    if (claims.length >= L.claims_count_refer || paid > L.claims_total_refer)
      flag("R10", "refer", `${claims.length} claims totalling ${money(paid)}`);
    const said = v(facts.claims_stated);
    if (said != null && said !== claims.length)
      mismatches.push(`The application says ${said} claim(s) but the claims history lists ${claims.length}`);
  }

  // Is the claims history really theirs? (R19)
  const historyName = v(h?.insured);
  if (historyName && !sameName(historyName, v(facts.insured)))
    need("R19", `Claims history in the name of ${v(facts.insured)}. This one is for ${historyName}`);

  // A loss mentioned anywhere must also be in the claims history. (R20)
  for (const m of facts.losses_mentioned ?? []) {
    const amount = v(m.amount), year = v(m.year);
    if (!amount && !year) continue; // "one small loss a while back" gives us nothing to look for
    const listed = claims.some((c) => (amount && Math.abs(v(c.amount) - amount) <= 0.1 * amount) || (!amount && String(v(c.date)).startsWith(String(year))));
    const about = [v(m.what), year && `in ${year}`, amount && money(amount)].filter(Boolean).join(", ");
    if (!listed) need("R20", `Claims history that includes this loss: ${about}. It is mentioned in ${m.what?.doc ?? m.amount?.doc} but not in the claims history`, `Claims history that includes this loss, or a note explaining why it is not there: ${about}`);
  }

  // Other open files that are the same business (R13), or may be one business split in two (R18).
  const me = summary(null, facts);
  let together = total;
  const partners = [], related = [];
  for (const other of otherOpenFiles) {
    const link = compare(me, other);
    if (link) related.push({ id: other.id, insured: other.insured, ...link });
    if (link?.how === "same" && other.broker !== me.broker)
      need("R13", `Written confirmation of the broker. ${other.broker} also sent this business, as ${other.insured} (${link.why})`, "A signed letter from the customer confirming which broker acts for them");
    else if (link?.how === "same") need("R13", `Whether this replaces the file already open for ${other.insured} (${link.why})`, "Whether this replaces the submission you already sent us for this business");
    else if (link) { partners.push({ ...other, why: link.why }); together += other.total; }
  }
  if (partners.length) {
    const names = partners.map((p) => p.insured).join(" and ");
    mismatches.push(`May be connected to ${names}: ${partners.map((p) => p.why).join("; ")}. Together they are insured for ${money(together)}`);
    const alone = guide.authority.levels[whoCanDecide(total, guide)].role, joint = guide.authority.levels[whoCanDecide(together, guide)].role;
    if (alone !== joint) need("R18", `Whether this and ${names} are one business. Apart, each is within the limit of the ${alone.toLowerCase()}. Together they need the ${joint.toLowerCase()}`, "Who owns this business and its buildings, and any other business they own at or next to these addresses");
  }

  // Put it together
  blocking = blocking.filter((b) => !(PERSON_CAN_SETTLE.includes(b.rule) && settled.includes(b.message)));
  const has = (outcome) => flags.some((f) => f.outcome === outcome);
  const suggestion = has("decline") ? "decline" : blocking.length ? "ask_broker" : has("refer") ? "refer" : "quote";
  const levels = guide.authority.levels;
  const bySize = whoCanDecide(together, guide); // connected files count as one
  // R16: a referral goes one level above the person who could decide on size alone.
  const level = has("refer") && !has("decline") ? Math.min(bySize + 1, levels.length - 1) : bySize;

  return { suggestion, decider: levels[level].role, total, together, related, blocking, confirmLater, flags, mismatches, mayQuote: !flags.length && !blocking.length, guideVersion: guide.version };
}
