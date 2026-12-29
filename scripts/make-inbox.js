// npm run inbox. Turns the sample files and the saved agent replies into the inbox the app opens with.
// The files it writes are kept in the repo, and a test fails if they are out of date.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { readFiles } from "../lib/read-files.js";
import { read } from "../lib/pipeline.js";
import { parseReply } from "../lib/lyzr.js";
import { buildDesk } from "../lib/desk.js";

const root = new URL("..", import.meta.url).pathname, json = (p) => JSON.parse(readFileSync(root + p)), text = (p) => readFileSync(root + p, "utf8");
const env = Object.fromEntries(text(".env.example").split("\n").filter((l) => /^\w+=/.test(l)).map((l) => l.split("=")));
const agents = Object.fromEntries(json("agents/lyzr-setup.json").map((a) => [a.name.split(" ")[1].toLowerCase(), { name: a.name, id: env[a.env], model: `${a.provider_id}/${a.model}` }]));
const files = (dir) => readdirSync(root + dir).sort().map((name) => ({ name, buffer: readFileSync(`${root}${dir}/${name}`) }));
const { received_on } = json("evals/true-facts.json");

// The same code path as a live run. Only the call to Lyzr is replaced by the reply Lyzr gave when we ran it.
async function fromSaved(id, docs, key = id) {
  const replies = [];
  const ask = async (agent, _message, session) => {
    const raw = text(`evals/replies/${key}.${agent}${session.endsWith("-retry") ? "-retry" : ""}.txt`);
    replies.push({ agent, reply: raw });
    return { answer: parseReply(raw), raw, ms: null };
  };
  const r = await read({ id, docs }, ask);
  return { facts: r.facts, second: r.second, unproven: r.unproven, readBy: { how: "saved", at: "2026-12-29", agents, replies } };
}

const inbox = [];
for (const id of readdirSync(root + "public/samples").sort()) {
  const got = await readFiles(files(`public/samples/${id}`));
  inbox.push({ id, receivedOn: received_on, ...got, ...(await fromSaved(id, got.docs)) });
}
const replies = {};
for (const id of readdirSync(root + "public/broker-replies")) {
  const first = inbox.find((f) => f.id === id), got = await readFiles(files(`public/broker-replies/${id}`)), docs = { ...first.docs, ...got.docs };
  replies[id] = { docs, documents: [...first.documents, ...got.documents], ...(await fromSaved(id, docs, `${id}+reply`)) };
}

mkdirSync(root + "data", { recursive: true }); mkdirSync(root + "public/data", { recursive: true });
writeFileSync(root + "data/inbox.json", JSON.stringify(inbox)); writeFileSync(root + "data/sample-replies.json", JSON.stringify(replies));

// The test page: what each file was built to catch, what happened the first time, and what happens now.
const first = {};
for (const dir of ["attack-first-run", "attack-2-first-run"]) for (const l of text(`evals/${dir}/score.txt`).split("\n")) { const m = /^(ok|MISS)\s+(\S+)\s+(\S+)/.exec(l); if (m) first[m[2]] = { right: m[1] === "ok", got: m[3] }; }
const now = Object.fromEntries(json("evals/agent-results.json").map((r) => [r.id, { right: !r.wrong.length, got: r.suggestion }]));
const set = (p, name) => Object.entries(json(p).answers).map(([id, a]) => ({ id, name: inbox.find((f) => f.id === id).facts.insured.value, set: name, trap: a.trap, want: a.suggestion, first: first[id] ?? null, now: now[id] ?? null }));
writeFileSync(root + "public/data/tests.json", JSON.stringify([...set("evals/answers.json", "everyday"), ...set("evals/attacks.json", "attack one"), ...set("evals/attacks-2.json", "attack two")]));
const count = {}; for (const f of buildDesk(inbox, [], json("guide/guide.json"))) count[f.suggestion] = (count[f.suggestion] ?? 0) + 1;
console.log(`${inbox.length} files in the inbox, ${Object.keys(replies).length} sample broker replies.`, count);
