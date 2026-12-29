// Everything a person can do to a file. Each action is checked here, on the server, then added to the record.
import { whyNot, levelOf } from "./authority.js";
import { readCorrection } from "./correct.js";
import { PERSON_CAN_SETTLE } from "./checks.js";
import { sendToPolicySystem } from "./policy-system.js";

const stop = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const text = (x, max = 4000) => String(x ?? "").trim().slice(0, max);
const KIND = { quote: "quoted", decline: "declined", refer: "referred", ask: "asked_broker", reopen: "reopened", settle: "settled", correct: "corrected" };

// What was known when the decision was made. Kept whole, so the record still makes sense after the guide or the agents change.
export const snapshot = (f) => ({
  facts: f.facts, documents: f.documents, readBy: f.readBy, guideVersion: f.guideVersion, summary: f.summary, suggestion: f.suggestion, reasons: f.reasons,
  recheck: f.recheck, settled: f.settled, corrections: f.corrections, concerns: f.concerns, confirmLater: f.checks.confirmLater, decider: f.checks.decider, total: f.checks.total, together: f.checks.together,
});

export async function act({ desk, file, person, action, body, guide, store }) {
  if (!KIND[action]) stop("Unknown action");
  const no = whyNot(action, person, file, guide);
  if (no) stop(no, 403);
  if (body.stamp !== file.stamp) stop("This file changed after you opened it. Read it again, then decide", 409);
  const add = (kind, data) => store.add({ desk, file: file.id, kind, person: person.name, role: person.role, data });

  if (action === "ask") {
    const subject = text(body.subject, 200), message = text(body.message);
    if (!subject || !message) stop("Write a subject and a message first");
    return add(KIND.ask, { to: file.facts.broker?.value ?? "the broker", subject, message, edited: message !== (file.email?.body ?? "").trim() });
  }

  const reason = text(body.reason, 1500);
  if (reason.length < 10) stop("Write your reason in a sentence. It goes on the record");
  if (action === "correct") {
    const c = readCorrection(file.facts, body.path, body.value, guide), node = c.path.split(".").reduce((n, k) => n?.[k], file.facts), place = /^locations\.(\d+)/.exec(c.path);
    const name = { insured: "the business name", insured_value: "insured value", year_built: "year built", start_date: "the start date", stated_total: "the stated total", claims_stated: "the number of claims stated", issued_on: "the date of the claims history", years_covered: "the years covered" }[c.path.split(".").at(-1)] ?? c.path.split(".").at(-1).replace(/_/g, " ");
    return add(KIND.correct, { ...c, label: place ? `${name} for ${file.facts.locations[place[1]].name?.value ?? "a location"}` : name, reason, doc: node?.doc, line: node?.line });
  }
  if (action === "settle") {
    const item = file.checks.blocking.find((b) => b.message === body.item && PERSON_CAN_SETTLE.includes(b.rule));
    return item ? add(KIND.settle, { item: item.message, rule: item.rule, reason }) : stop("Only a document can settle this one. Ask the broker for it");
  }
  if (action === "reopen") return add(KIND.reopen, { reason });
  if (action === "refer") {
    const levels = guide.authority.levels, toLevel = Math.min(Math.max(levelOf(person.role, guide) + 1, file.quoteLevel), levels.length - 1);
    return add(KIND.refer, { reason, toLevel, to: levels[toLevel].role, ...snapshot(file) });
  }

  // Before a quote, the person must say they looked at each thing marked for checking.
  if (action === "quote" && file.recheck.some((_, i) => !(body.checked ?? []).includes(i))) stop("Tick each item you were asked to check first");
  const followed = file.suggestion === action;
  const row = await add(KIND[action], { reason, followed, checked: action === "quote" ? file.recheck.map((r) => r.what) : [], ...snapshot(file) });
  await add("sent_to_policy_system", sendToPolicySystem({ desk, file, decision: KIND[action], by: { ...person, at: row.at } }));
  return row;
}
