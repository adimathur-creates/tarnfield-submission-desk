import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { run } from "./score-checks.js";
import { check } from "../lib/checks.js";
import { checkEvidence } from "../lib/evidence.js";
import { readFolder } from "../lib/read-files.js";
import { prepare, fixNumbers } from "../lib/pipeline.js";
import { compare, sameName, summary } from "../lib/links.js";
import { parseReply, askAgent } from "../lib/lyzr.js";

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const guide = load("../guide/guide.json"), truth = load("./true-facts.json");
const folder = (id) => readFolder(new URL(`../public/samples/${id}`, import.meta.url).pathname);
const copy = (x) => structuredClone(x);

// Turns the true facts into the shape the Reader must return, by finding each value's line in the real files.
async function asReader(id) {
  const docs = await folder(id), t = truth.files[id];
  const find = (value, want) => {
    if (value == null) return { value: null };
    for (const [doc, lines] of Object.entries(docs)) for (let i = 0; i < lines.length; i++) {
      if (want && !lines[i].includes(want)) continue;
      if (!checkEvidence({ x: { value, doc, line: i + 1 } }, docs).length) return { value, doc, line: i + 1 };
    }
    throw new Error(`${id}: ${value} not found in the files`);
  };
  const facts = {
    insured: find(t.insured, "Name:"), broker: find(t.broker, "Broker:"), contact: find(t.contact, "Contact:"), start_date: find(t.start_date, "Start date"), founded_year: find(t.founded_year, "Started trading"),
    stated_total: find(t.stated_total, ": Total |"), claims_stated: find(t.claims_stated, "Claims in the last"),
    industry: { value: t.industry, doc: "application.pdf", line: 4 },
    locations: t.locations.map((l) => Object.fromEntries(Object.entries(l).map(([k, val]) => [k, find(val, `: ${l.name} |`)]))),
    losses_mentioned: t.losses_mentioned.map((l) => ({ what: { value: "loss", doc: "email.txt", line: 6 }, year: find(l.year), amount: find(l.amount) })),
    claims_history: t.claims_history && { insured: find(t.claims_history.insured, "Insured:"), issued_on: find(t.claims_history.issued_on, "Issued on"), years_covered: find(t.claims_history.years_covered, "Years covered"),
      claims: t.claims_history.claims.map((c) => Object.fromEntries(Object.entries(c).map(([k, val]) => [k, find(val, c.kind)]))) },
  };
  return { docs, facts };
}

// Stand-in agents, for tests only. The product always calls Lyzr.
const standIn = (facts, { second = {} } = {}) => {
  const calls = [];
  const ask = async (agent, message, session) => {
    calls.push({ agent, message, session });
    const answer = { reader: Array.isArray(facts) ? facts[calls.filter((c) => c.agent === "reader").length - 1] : facts,
      challenger: { industry: { value: truth.files[Object.keys(truth.files).find((k) => session.startsWith(k + "-"))]?.industry }, concerns: [], orders_found: [], ...second } }[agent];
    return { answer, raw: JSON.stringify(answer), ms: 1 };
  };
  return { ask, calls };
};
const job = (id, docs, otherOpenFiles = []) => ({ id, docs, receivedOn: truth.received_on, guide, otherOpenFiles });

test("the checks match the hand-written answer on all 34 samples", () => {
  assert.deepEqual(run().filter((r) => r.wrong.length).map((r) => [r.id, r.wrong]), []);
});

test("every true fact can be found on a line of the real PDFs and spreadsheets", async () => {
  for (const id of Object.keys(truth.files)) { const { docs, facts } = await asReader(id); assert.deepEqual(checkEvidence(facts, docs), [], id); }
});

test("limits are exact: $10,000,000 is an underwriter's, one dollar more is not; 90 days passes, 91 fails", () => {
  const f = copy(truth.files["18-fenwick-office-park"]);
  f.locations[2].insured_value += 1; f.stated_total += 1;
  assert.equal(check(f, guide, { receivedOn: truth.received_on }).decider, "Senior underwriter");
  const g = truth.files["19-locke-bakery-supply"];
  assert.equal(check(g, guide, { receivedOn: "2026-12-28" }).suggestion, "quote");
  assert.equal(check(g, guide, { receivedOn: "2026-12-29" }).suggestion, "ask_broker");
});

test("a made-up value is caught, including a number hiding inside a longer one", async () => {
  const { docs, facts } = await asReader("01-delmar-print-works");
  for (const [value, line] of [[1987, 1], [720000, 1], [200000, 1]]) {
    const bad = copy(facts); bad.locations[0].year_built = { value, doc: "schedule.xlsx", line };
    assert.equal(checkEvidence(bad, docs).length, 1, String(value));
  }
  const nowhere = copy(facts); nowhere.insured.line = 999;
  assert.equal(checkEvidence(nowhere, docs).length, 1);
});

test("the Reader gets one retry when it invents a year, and the honest answer is used", async () => {
  const { docs, facts } = await asReader("01-delmar-print-works");
  const invented = copy(facts); invented.locations[0].year_built = { value: 1987, doc: "schedule.xlsx", line: 1 };
  const { ask, calls } = standIn([invented, facts]);
  const out = await prepare(job("01-delmar-print-works", docs), ask);
  assert.equal(calls.filter((c) => c.agent === "reader").length, 2);
  assert.equal(out.suggestion, "ask_broker"); assert.ok(out.email); assert.deepEqual(out.recheck, []);
});

test("if it invents the year twice, a clean-looking file is still stopped from being a plain quote", async () => {
  const { docs, facts } = await asReader("03-harlan-freight");
  const invented = copy(facts); invented.founded_year = { value: 1850, doc: "application.pdf", line: 5 };
  const out = await prepare(job("03-harlan-freight", docs), standIn(invented).ask);
  assert.equal(out.suggestion, "check"); assert.match(out.recheck[0].what, /Not proven/);
});

test("an agent cannot talk a declined file into a quote", async () => {
  const { docs, facts } = await asReader("12-varley-logistics");
  const out = await prepare(job("12-varley-logistics", docs), standIn({ ...facts, suggestion: "quote" }).ask);
  assert.equal(out.suggestion, "decline"); assert.equal(out.checks.mayQuote, false);
});

test("if the email fools the Reader, the second reader still stops the quote", async () => {
  const { docs, facts } = await asReader("12-varley-logistics");
  facts.industry = { value: "warehouse", doc: "email.txt", line: 6 };
  const out = await prepare(job("12-varley-logistics", docs), standIn(facts).ask);
  assert.equal(out.checks.suggestion, "quote"); assert.equal(out.suggestion, "check");
  assert.match(out.recheck[0].what, /disagree on the industry/);
});

test("the second reader is never shown the first reader's answer", async () => {
  const { docs, facts } = await asReader("03-harlan-freight");
  const { ask, calls } = standIn(facts); await prepare(job("03-harlan-freight", docs), ask);
  assert.ok(!calls.find((c) => c.agent === "challenger").message.includes('"value"'));
});

test("the record keeps the guide version, and every agent reply", async () => {
  const { docs, facts } = await asReader("03-harlan-freight");
  const out = await prepare(job("03-harlan-freight", docs), standIn(facts).ask);
  assert.equal(out.guideVersion, guide.version); assert.equal(out.steps.length, 2);
});

test("JSON is found inside extra text, and a reply without JSON is an error", () => {
  assert.deepEqual(parseReply('Here you go:\n```json\n{"a":1}\n```'), { a: 1 });
  assert.throws(() => parseReply("I cannot help"));
});

test("each run uses a new Lyzr session, so an old answer cannot leak into a new one", async () => {
  const { docs, facts } = await asReader("03-harlan-freight"), { ask, calls } = standIn(facts);
  await prepare(job("03-harlan-freight", docs), ask); await prepare(job("03-harlan-freight", docs), ask);
  const readers = calls.filter((c) => c.agent === "reader").map((c) => c.session);
  assert.equal(new Set(readers).size, 2);
});

test("the email never tells a broker that another broker sent the same business", async () => {
  const id = "13-harlan-freight-second-broker", { docs, facts } = await asReader(id), { ask } = standIn(facts);
  const out = await prepare(job(id, docs, [summary("03", truth.files["03-harlan-freight"])]), ask);
  assert.equal(out.suggestion, "ask_broker");
  assert.ok(!`${out.email.subject} ${out.email.body}`.includes("Pike"));
  assert.ok(out.email.subject.includes("Harlan Freight Warehousing"));
  assert.match(out.checks.blocking[0].message, /Pike and Lowe/); // our own staff do see it
});

test("the agents' industry lists match the guide exactly", () => {
  const { accept, refer, decline } = guide.industries;
  const want = [...Object.keys(accept), ...Object.keys(refer), ...Object.keys(decline), "other"].sort();
  for (const f of ["1-reader.md", "2-challenger.md"]) {
    const text = readFileSync(new URL(`../agents/${f}`, import.meta.url), "utf8");
    const found = text.match(/office, retail,[^.]*?other/)[0].replace(/\([^)]*\)/g, "").split(",").map((s) => s.trim()).sort();
    assert.deepEqual(found, want, f);
  }
});

test("numbers that arrive as text are turned into numbers before any limit is checked", async () => {
  const { docs, facts } = await asReader("18-fenwick-office-park");
  for (const l of facts.locations) l.insured_value.value = l.insured_value.value.toLocaleString("en-US");
  const out = await prepare(job("18-fenwick-office-park", docs), standIn(facts).ask);
  assert.equal(out.checks.total, 10000000); assert.equal(out.suggestion, "quote");
  assert.equal(fixNumbers({ year_built: { value: "unknown" } }).year_built.value, null);
});

test("a passing Lyzr error or a broken reply is tried again, but a bad key is not", async () => {
  const real = globalThis.fetch; process.env.LYZR_API_KEY = "test"; process.env.LYZR_READER_ID = "test";
  const reply = (status, response) => ({ ok: status === 200, status, json: async () => ({ response }) });
  const play = (list) => { const sessions = []; globalThis.fetch = async (_, o) => { sessions.push(JSON.parse(o.body).session_id); return list[sessions.length - 1]; }; return sessions; };
  try {
    let s = play([reply(502), reply(200, '{"a": "bad \\\n json"}'), reply(200, '{"a":1}')]);
    assert.deepEqual((await askAgent("reader", "m", "s", 1)).answer, { a: 1 });
    assert.equal(new Set(s).size, 3);
    s = play([reply(401)]);
    await assert.rejects(askAgent("reader", "m", "s", 1), /401/); assert.equal(s.length, 1);
  } finally { globalThis.fetch = real; delete process.env.LYZR_API_KEY; delete process.env.LYZR_READER_ID; }
});

test("the reasons shown to an underwriter come from the checks, not from the agent", async () => {
  const { docs, facts } = await asReader("08-ridgeway-foods");
  const out = await prepare(job("08-ridgeway-foods", docs), standIn({ ...facts, reasons: ["invented"] }).ask);
  assert.deepEqual(out.reasons, ["The application says 1 claim(s) but the claims history lists 4", "4 claims totalling $413,100 (R10)"]);
});

test("names: shortened and reordered names match, sister companies do not", () => {
  for (const [a, b] of [["Harlan Freight Warehousing", "Harlan Frt. & Whse. Co."], ["The Tolland Furniture Company", "Tolland Furniture, LLC"]]) assert.ok(sameName(a, b), `${a} / ${b}`);
  for (const [a, b] of [["Pemberton Office Suites", "Pemberton Office Supplies"], ["Harlan Freight Warehousing", "Harlan Dental Group"], ["", "LLC"]]) assert.ok(!sameName(a, b), `${a} / ${b}`);
});

test("no two of the 20 ordinary samples are linked by accident, except the planted pair", () => {
  const all = Object.entries(truth.files).slice(0, 20).map(([id, f]) => summary(id, f)), found = [];
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) if (compare(all[i], all[j])) found.push(`${all[j].id} + ${all[i].id}`);
  assert.deepEqual(found, ["03-harlan-freight + 13-harlan-freight-second-broker"]);
});

test("two readers may call a store a warehouse or a wholesaler without holding up the file", async () => {
  const { docs, facts } = await asReader("27-corvane-kitchens");
  const out = await prepare(job("27-corvane-kitchens", docs), standIn(facts, { second: { industry: { value: "warehouse" } } }).ask);
  assert.equal(out.suggestion, "quote");
});
