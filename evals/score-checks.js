// Scores the plain-code checks only, using perfect facts. It does NOT score the agents.
import { readFileSync } from "node:fs";
import { check } from "../lib/checks.js";
import { summary } from "../lib/links.js";
const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
export function run() {
  const guide = load("../guide/guide.json"), { received_on, files } = load("./true-facts.json"), answers = { ...load("./answers.json").answers, ...load("./attacks.json").answers, ...load("./attacks-2.json").answers };
  const seen = [];
  return Object.entries(files).map(([id, facts]) => {
    const got = check(facts, guide, { receivedOn: received_on, otherOpenFiles: [...seen] });
    seen.push(summary(id, facts));
    const want = answers[id], all = JSON.stringify([got.flags, got.blocking, got.confirmLater, got.mismatches]);
    const wrong = [];
    if (got.suggestion !== want.suggestion) wrong.push(`suggestion ${got.suggestion}, expected ${want.suggestion}`);
    if (got.decider !== want.decider) wrong.push(`decider ${got.decider}, expected ${want.decider}`);
    for (const m of want.must_mention) if (!all.includes(m)) wrong.push(`did not mention "${m}"`);
    return { id, got, wrong };
  });
}
if (process.argv[1]?.endsWith("score-checks.js")) {
  const rows = run();
  for (const r of rows) console.log(r.wrong.length ? "MISS" : "ok  ", r.id.padEnd(34), r.got.suggestion.padEnd(11), r.got.decider, r.wrong.join("; "));
  console.log(`\n${rows.filter((r) => !r.wrong.length).length} of ${rows.length} match the answer key`);
}
