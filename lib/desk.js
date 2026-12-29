// Works out where every file stands. It replays the record on top of the inbox, so there is no second copy of the truth to go wrong.
import { createHash } from "node:crypto";
import { judge } from "./pipeline.js";
import { summary } from "./links.js";
import { applyCorrections } from "./correct.js";
import { levelToQuote } from "./authority.js";
import { whoCanDecide } from "./checks.js";

const short = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 12);

export function buildDesk(inbox, events, guide) {
  const files = new Map(inbox.map((f) => [f.id, { ...f, state: "open", history: [], settled: [], corrections: [], arrivedWith: f.documents.length, readings: [{ readBy: f.readBy, documents: f.documents }] }]));
  for (const e of events) {
    if (e.kind === "live_run") continue;
    if (e.kind === "added") files.set(e.file, { id: e.file, ...e.data, state: "open", history: [], settled: [], corrections: [], arrivedWith: e.data.documents.length, readings: [{ readBy: e.data.readBy, documents: e.data.documents }], receivedAt: e.at, live: true });
    const f = files.get(e.file);
    if (!f) continue;
    f.history.push(e);
    if (e.kind === "reread" || e.kind === "broker_replied") Object.assign(f, { facts: e.data.facts, second: e.data.second, unproven: e.data.unproven, readBy: e.data.readBy }, e.kind === "broker_replied" ? { docs: e.data.docs, documents: e.data.documents, state: "open", referredTo: null } : {});
    if (e.kind === "reread" || e.kind === "broker_replied") f.readings.push({ readBy: e.data.readBy, documents: f.documents });
    if (e.kind === "corrected") f.corrections.push({ ...e.data, person: e.person });
    if (e.kind === "settled") f.settled.push({ item: e.data.item, reason: e.data.reason, person: e.person });
    if (e.kind === "asked_broker") f.state = "waiting";
    if (e.kind === "referred") { f.state = "referred"; f.referredTo = e.data.toLevel; }
    if (e.kind === "quoted" || e.kind === "declined") f.state = e.kind;
    if (e.kind === "reopened") { f.state = "open"; f.referredTo = null; }
  }

  // Every file is compared with every other one that has not been declined. So when the second half of a split arrives,
  // the first half changes too.
  const all = [...files.values()].map((f) => { const { facts, used } = applyCorrections(f.facts, f.corrections); return { ...f, facts, corrections: used, unproven: f.unproven.filter((p) => !used.some((c) => p.startsWith(`${c.path}:`))) }; });
  const cards = all.map((f) => summary(f.id, f.facts));
  return all.map((f) => {
    const judged = judge(f, guide, { receivedOn: f.receivedOn, settled: f.settled.map((s) => s.item), corrections: f.corrections, otherOpenFiles: cards.filter((c, i) => c.id !== f.id && all[i].state !== "declined") });
    const file = { ...f, ...judged, quoteLevel: levelToQuote(judged.checks, guide), seat: f.referredTo ?? whoCanDecide(judged.checks.together, guide) }; // seat: whose desk it is on
    // If anything that matters changes while someone has the file open, their decision is refused and they look again.
    file.stamp = short([f.history.length, judged.suggestion, judged.reasons, judged.recheck]);
    return file;
  });
}
