// Runs the real product pipeline on the samples with real Lyzr replies.
// Replies are saved in evals/replies, so a run can be repeated and audited without paying twice.
// Any reply not saved yet has its message written to evals/pending. With LYZR_API_KEY set and --live, it calls Lyzr itself.
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { readFolder } from "../lib/read-files.js";
import { prepare } from "../lib/pipeline.js";
import { summary } from "../lib/links.js";
import { parseReply, askAgent } from "../lib/lyzr.js";
const here = new URL(".", import.meta.url).pathname, load = (p) => JSON.parse(readFileSync(here + p));
const guide = load("../guide/guide.json"), { received_on, files } = load("true-facts.json"), answers = { ...load("answers.json").answers, ...load("attacks.json").answers, ...load("attacks-2.json").answers };
const only = process.argv.slice(2).filter((a) => !a.startsWith("--")), live = process.argv.includes("--live");
rmSync(here + "pending", { recursive: true, force: true }); mkdirSync(here + "pending", { recursive: true }); mkdirSync(here + "replies", { recursive: true });
class Waiting extends Error {}
let done = 0, right = 0; const seen = [], results = [];
for (const [id, truth] of Object.entries(files)) {
  const otherOpenFiles = [...seen]; seen.push(summary(id, truth));
  if (only.length && !only.some((o) => id.startsWith(o))) continue;
  const waiting = [];
  const ask = async (agent, message, session) => {
    const key = `${id}.${agent}${session.endsWith("-retry") ? "-retry" : ""}`;
    const saved = `${here}replies/${key}.txt`;
    const stamp = createHash("sha256").update(message).digest("hex");
    if (!existsSync(saved) && live) writeFileSync(saved, (await askAgent(agent, message, session)).raw);
    if (!existsSync(saved)) { writeFileSync(`${here}pending/${key}.txt`, message); waiting.push(`${key} sha256:${stamp}:${here}pending/${key}.txt (${message.length})`); throw new Waiting(); }
    const raw = readFileSync(saved, "utf8"); return { answer: parseReply(raw), raw, ms: null };
  };
  try {
    const out = await prepare({ id, docs: await readFolder(`${here}../public/samples/${id}`), receivedOn: received_on, guide, otherOpenFiles }, ask);
    const want = answers[id], all = JSON.stringify([out.checks, out.concerns, out.recheck]), wrong = [];
    if (out.suggestion !== want.suggestion) wrong.push(`suggested ${out.suggestion}, expected ${want.suggestion}`);
    if (out.decider !== want.decider) wrong.push(`decider ${out.decider}, expected ${want.decider}`);
    for (const m of want.must_mention) if (!all.includes(m)) wrong.push(`did not mention "${m}"`);
    done++; if (!wrong.length) right++;
    results.push({ ...out, wrong, retried: out.steps.some((s, i, a) => s.agent === "reader" && a.findIndex((x) => x.agent === "reader") !== i) });
    console.log(wrong.length ? "MISS" : "ok  ", id.padEnd(33), out.suggestion.padEnd(11), out.decider, wrong.join("; "), out.recheck.length ? `| recheck: ${out.recheck.map((r) => r.what).join(" / ")}` : "");
  } catch (e) { await new Promise((r) => setTimeout(r, 30)); if (!(e instanceof Waiting)) console.log("ERR ", id, e.message); else for (const w of waiting) console.log("WAIT", w); }
}
writeFileSync(here + "agent-results.json", JSON.stringify(results, null, 1));
console.log(`\n${right} of ${done} finished files match the answer key`);
