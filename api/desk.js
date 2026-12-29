// The queue: every file, where it stands and who can decide it.
import { deskId, guide, handle, inbox, openDesk } from "../lib/server.js";
import { buildDesk } from "../lib/desk.js";
import { PEOPLE } from "../lib/people.js";
import { isLive } from "../lib/live.js";

export default handle(async (req) => {
  // If the record cannot be reached the inbox still opens, read only, and says so.
  let trouble = null, desk;
  try { desk = await openDesk(deskId(req.query.desk)); }
  catch (e) {
    if (e.status === 400) throw e;
    trouble = "The record cannot be reached right now, so nothing can be saved. You can still read the files.";
    desk = { events: [], files: buildDesk(inbox, [], guide) };
  }
  return {
    people: PEOPLE, guide, live: isLive(), trouble,
    files: desk.files.map((f) => ({ id: f.id, insured: f.facts.insured?.value ?? "Name missing", broker: f.facts.broker?.value ?? "Broker missing", receivedOn: f.receivedOn, live: f.live, summary: f.summary, suggestion: f.suggestion,
      state: f.state, referredTo: f.referredTo ?? null, decider: f.decider, quoteLevel: f.quoteLevel, seat: f.seat, total: f.checks.total, recheck: f.recheck.length, last: f.history.at(-1) && { person: f.history.at(-1).person, at: f.history.at(-1).at, kind: f.history.at(-1).kind } })),
    policySystem: desk.events.filter((e) => e.kind === "sent_to_policy_system").map((e) => ({ at: e.at, file: e.file, ...e.data })),
    decisions: desk.events.filter((e) => ["quoted", "declined", "referred"].includes(e.kind)).map((e) => ({ at: e.at, file: e.file, kind: e.kind, person: e.person, role: e.role, reason: e.data.reason, suggestion: e.data.suggestion, followed: e.data.followed, insured: e.data.facts?.insured?.value })),
  };
});
