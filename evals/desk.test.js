// Uses the desk the way people will, and tries to break its rules by calling the server directly.
process.env.STORE = "memory"; delete process.env.LYZR_API_KEY;
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const [desk, file, act, read] = await Promise.all(["desk", "file", "act", "read"].map(async (n) => (await import(`../api/${n}.js`)).default));

const call = async (fn, req) => { const out = {}; await fn(req, { setHeader() {}, status(n) { out.status = n; return this; }, json(x) { out.body = x; } }); return out; };
const newDesk = () => {
  const d = randomUUID();
  return {
    all: async () => (await call(desk, { query: { desk: d } })).body,
    open: async (id) => (await call(file, { query: { desk: d, id } })).body,
    act: async function (person, id, action, more = {}) { return call(act, { method: "POST", body: { desk: d, person, id, action, stamp: (await this.open(id)).stamp, reason: "A reason long enough to keep", ...more } }); },
    read: (body) => call(read, { method: "POST", body: { desk: d, person: "joan", ...body } }),
  };
};
const refused = (r, pattern, status = 403) => { assert.equal(r.status, status, JSON.stringify(r.body)); assert.match(r.body.error, pattern); };

test("Delmar from start to finish: ask, reply, refer, quote, and only then the policy system", async () => {
  const d = newDesk(), id = "01-delmar-print-works";
  assert.equal((await d.act("joan", id, "ask", { subject: "Year built", message: "When was Dayton built?" })).status, 200);
  assert.equal((await d.open(id)).state, "waiting");
  assert.equal((await d.read({ what: "reply", id, sample: true })).status, 200);
  let f = await d.open(id);
  assert.equal(f.suggestion, "quote"); assert.equal(f.facts.locations[0].year_built.value, 2001); assert.equal(f.facts.locations[0].year_built.doc, "broker-reply.txt"); assert.equal(f.readings.length, 2);
  refused(await d.act("marcus", id, "quote"), /above your limit/);
  assert.equal((await d.act("marcus", id, "refer")).status, 200);
  assert.equal((await d.all()).policySystem.length, 0);
  assert.equal((await d.act("helen", id, "quote")).status, 200);
  const all = await d.all();
  assert.equal(all.policySystem.length, 1); assert.equal(all.policySystem[0].total_insured_value, 18400000);
  f = await d.open(id);
  const kept = f.history.find((e) => e.kind === "quoted").data;
  assert.equal(kept.guideVersion, all.guide.version); assert.equal(kept.documents.length, 5); assert.equal(kept.reason, "A reason long enough to keep"); assert.equal(kept.facts.insured.value, "Delmar Print Works");
});

test("assistants and compliance cannot decide, whatever they send to the server", async () => {
  const d = newDesk();
  for (const a of ["quote", "refer", "decline", "settle"]) { refused(await d.act("joan", "18-fenwick-office-park", a), /underwriter decides/); refused(await d.act("nadia", "18-fenwick-office-park", a), /change nothing/); }
  refused(await d.act("nadia", "01-delmar-print-works", "ask", { subject: "x", message: "y" }), /change nothing/);
  refused(await d.act("nobody", "18-fenwick-office-park", "quote"), /who you are/, 400);
});

test("authority: exactly $10m is fine for an underwriter, $62m needs the chief, and an exception always goes one level up", async () => {
  const d = newDesk();
  refused(await d.act("helen", "04-benning-hotels", "quote"), /chief underwriting officer/);
  assert.equal((await d.act("graham", "04-benning-hotels", "quote")).status, 200);
  assert.equal((await d.act("marcus", "18-fenwick-office-park", "quote")).status, 200);
  refused(await d.act("marcus", "16-cedar-hollow-lodge", "quote"), /exception to the guide/);
  assert.equal((await d.act("helen", "16-cedar-hollow-lodge", "quote")).status, 200);
});

test("no decision without a reason, without ticking what must be checked, or on a file that changed", async () => {
  const d = newDesk();
  refused(await d.act("marcus", "18-fenwick-office-park", "quote", { reason: "ok" }), /reason/, 400);
  refused(await d.act("helen", "06-tolland-furniture", "quote"), /Tick each item/, 400);
  assert.equal((await d.act("helen", "06-tolland-furniture", "quote", { checked: [0] })).status, 200);
  refused(await d.act("marcus", "33-harlan-dental", "quote", { stamp: "old" }), /changed after you opened it/, 409);
});

test("a decided file is closed until an underwriter reopens it, and the old decision stays", async () => {
  const d = newDesk(), id = "18-fenwick-office-park";
  await d.act("marcus", id, "decline");
  refused(await d.act("helen", id, "quote"), /already decided/);
  refused(await d.act("joan", id, "reopen"), /Only an underwriter/);
  assert.equal((await d.act("helen", id, "reopen")).status, 200);
  assert.equal((await d.act("marcus", id, "quote")).status, 200);
  assert.deepEqual((await d.open(id)).history.map((e) => e.kind), ["declined", "sent_to_policy_system", "reopened", "quoted", "sent_to_policy_system"]);
});

test("once referred up, a junior cannot take the file back", async () => {
  const d = newDesk(), id = "16-cedar-hollow-lodge";
  await d.act("marcus", id, "refer");
  refused(await d.act("marcus", id, "decline"), /theirs to decide/);
});

test("both halves of a split business stop, and saying it is fine still leaves it with the senior underwriter", async () => {
  const d = newDesk();
  for (const id of ["21-ashdown-showrooms", "22-tillman-row"]) { const f = await d.open(id); assert.equal(f.suggestion, "ask_broker", id); assert.equal(f.decider, "Senior underwriter", id); }
  const item = (await d.open("22-tillman-row")).checks.blocking[0].message;
  assert.equal((await d.act("marcus", "22-tillman-row", "settle", { item, reason: "Grace Tillman confirmed she owns both" })).status, 200);
  refused(await d.act("marcus", "22-tillman-row", "quote"), /above your limit/);
  assert.equal((await d.act("helen", "22-tillman-row", "quote")).status, 200);
});

test("a wrong fact can be corrected, but never quietly: the rules run again and the decider must look at it", async () => {
  const d = newDesk(), id = "04-benning-hotels", path = "locations.0.insured_value"; // $62m. Shrinking one hotel would bring it under $50m
  refused(await d.act("nadia", id, "correct", { path, value: "1" }), /change nothing/);
  refused(await d.act("joan", id, "correct", { path: "__proto__.x", value: "1" }), /cannot be corrected/, 400);
  refused(await d.act("joan", id, "correct", { path, value: "about five" }), /Write a number/, 400);
  assert.equal((await d.act("joan", id, "correct", { path, value: "$2,000,000", reason: "The schedule has one zero too many" })).status, 200);
  assert.equal((await d.open(id)).suggestion, "ask_broker"); // the schedule no longer adds up, so it stops
  await d.act("joan", id, "correct", { path: "stated_total", value: "46500000", reason: "And the total was wrong too" }); // hiding that as well
  const f = await d.open(id);
  assert.equal(f.checks.total, 46500000); assert.equal(f.suggestion, "check"); assert.match(f.recheck[0].what, /Joan Pruitt changed insured value for Allentown from \$17,500,000 to \$2,000,000/);
  refused(await d.act("helen", id, "quote"), /Tick each item/, 400);
  assert.equal((await newDesk().open(id)).checks.total, 62000000); // nobody else's copy changed
});

test("a person cannot wave away a missing document", async () => {
  const d = newDesk(), f = await d.open("07-kessler-machine-shop");
  refused(await d.act("marcus", f.id, "settle", { item: f.checks.blocking[0].message }), /Only a document/, 400);
});

test("three brokers sent Harlan Freight. Turning two away frees the third", async () => {
  const d = newDesk(), id = "03-harlan-freight";
  assert.equal((await d.open(id)).suggestion, "ask_broker");
  await d.act("marcus", "13-harlan-freight-second-broker", "decline"); await d.act("marcus", "23-harlan-frt-whse", "decline");
  assert.equal((await d.open(id)).suggestion, "quote");
});

test("one person's desk never shows another's", async () => {
  const a = newDesk(), b = newDesk();
  await a.act("marcus", "18-fenwick-office-park", "quote");
  assert.equal((await b.open("18-fenwick-office-park")).state, "open"); assert.equal((await b.all()).decisions.length, 0);
  assert.equal((await call(desk, { query: { desk: "' or 1=1" } })).status, 400);
});

test("uploads: without a Lyzr key it says so, and bad files are turned away in plain words", async () => {
  const d = newDesk(), b64 = (s) => Buffer.from(s).toString("base64");
  refused(await d.read({ what: "new", files: [{ name: "email.txt", base64: b64("Hello") }] }), /not switched on/, 503);
  refused(await d.read({ what: "new", files: [{ name: "run.exe", base64: b64("x") }] }), /use PDF/, 400);
  refused(await d.read({ what: "new", files: [{ name: "broken.pdf", base64: b64("not a pdf") }] }), /could not be opened/, 400);
  refused(await d.read({ what: "new", files: [{ name: "empty.txt", base64: b64(" ") }] }), /no text/, 400);
  refused(await d.read({ what: "new", person: "nadia", files: [] }), /change nothing/);
});

test("the inbox in the repo is up to date with the samples and saved replies", () => {
  const p = ["data/inbox.json", "data/sample-replies.json", "public/data/tests.json"].map((x) => new URL(`../${x}`, import.meta.url)), before = p.map((x) => readFileSync(x, "utf8"));
  execFileSync("node", [new URL("../scripts/make-inbox.js", import.meta.url).pathname]);
  p.forEach((x, i) => assert.ok(readFileSync(x, "utf8") === before[i], `${x.pathname} was out of date. Run npm run inbox`));
});

test("live reading: a good answer joins the inbox, and a badly shaped one is thrown away without breaking it", async () => {
  Object.assign(process.env, { LYZR_API_KEY: "test", LYZR_READER_ID: "r", LYZR_CHALLENGER_ID: "c" });
  const real = globalThis.fetch, d = newDesk(), files = [{ name: "Email 1.txt", base64: Buffer.from("Name: <b>Test & Co</b>\nPlace: Dayton OH 2000000 2001").toString("base64") }];
  const at = (value, line) => ({ value, doc: "email-1.txt", line });
  const good = { insured: at("<b>Test & Co</b>", 1), industry: at("office", 1), locations: [{ name: at("Dayton", 2), state: at("OH", 2), insured_value: at(2000000, 2), year_built: at(2001, 2) }], claims_history: null };
  const reply = (facts) => { globalThis.fetch = async (_, o) => ({ ok: true, json: async () => ({ response: JSON.stringify(JSON.parse(o.body).agent_id === "r" ? facts : { industry: at("office", 1), concerns: [], orders_found: [] }) }) }); };
  try {
    reply({ ...good, locations: [{ ...good.locations[0], name: at(5, 2) }, "nonsense", null] });
    refused(await d.read({ what: "new", files }), /could not use/, 502);
    assert.equal((await d.all()).files.length, 34);
    reply(good);
    const made = await d.read({ what: "new", files }); assert.equal(made.status, 200, JSON.stringify(made.body));
    const f = await d.open(made.body.id);
    assert.equal(f.suggestion, "ask_broker"); assert.ok(f.readBy.how === "live" && f.readBy.replies.length === 2); assert.equal((await d.all()).files.length, 35);
  } finally { globalThis.fetch = real; delete process.env.LYZR_API_KEY; }
});
