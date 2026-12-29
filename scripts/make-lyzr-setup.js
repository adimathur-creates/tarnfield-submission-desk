// Turns agents/*.md into the exact settings each Lyzr agent is created with. The .md files stay the only source.
import { readFileSync, writeFileSync } from "node:fs";
const S = {
  "1-reader": { env: "LYZR_READER_ID", provider_id: "openai", model: "gpt-4.1", temperature: 0, why: "Copying needs accuracy, not style" },
  "2-challenger": { env: "LYZR_CHALLENGER_ID", provider_id: "anthropic", model: "claude-sonnet-4-5", temperature: 0, why: "A different model family, so both readers are less likely to miss the same thing" },
};
const out = Object.entries(S).map(([file, s]) => {
  const t = readFileSync(new URL(`../agents/${file}.md`, import.meta.url), "utf8"), get = (k) => t.match(new RegExp(`\\*\\*${k}:\\*\\* (.*)`))[1];
  return { ...s, name: get("Name"), agent_role: get("Role"), agent_goal: get("Goal"), agent_instructions: t.split("## Instructions\n")[1].trim(), store_messages: false, max_iterations: 1 };
});
writeFileSync(new URL("../agents/lyzr-setup.json", import.meta.url), JSON.stringify(out, null, 2));
console.log(out.map((o) => `${o.name}: ${o.provider_id}/${o.model}, ${o.agent_instructions.length} characters`).join("\n"));
