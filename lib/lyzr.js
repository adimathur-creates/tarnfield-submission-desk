// Talks to the two agents in Lyzr Agent Studio. Keys and agent ids live in environment variables, never in the code.
const URL_ = "https://agent-prod.studio.lyzr.ai/v3/inference/chat/";
const ID = { reader: "LYZR_READER_ID", challenger: "LYZR_CHALLENGER_ID" };

export function parseReply(text) {
  const from = text.indexOf("{"), to = text.lastIndexOf("}");
  if (from < 0 || to < from) throw new Error("The agent did not reply with JSON");
  return JSON.parse(text.slice(from, to + 1));
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function askOnce(agent, message, sessionId) {
  const key = process.env.LYZR_API_KEY, agentId = process.env[ID[agent]];
  if (!key || !agentId) throw Object.assign(new Error(`Missing LYZR_API_KEY or ${ID[agent]}`), { final: true });
  const started = Date.now();
  const res = await fetch(URL_, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key },
    body: JSON.stringify({ user_id: "tarnfield-desk", agent_id: agentId, session_id: sessionId, message }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw Object.assign(new Error(`Lyzr replied ${res.status} for ${agent}`), { final: res.status === 401 || res.status === 403 });
  const { response } = await res.json();
  return { answer: typeof response === "string" ? parseReply(response) : response, raw: response, ms: Date.now() - started };
}

// While testing, Lyzr twice failed for a moment and one reply was not valid JSON. So try three times, each in a fresh session.
export async function askAgent(agent, message, sessionId, pause = 1500) {
  for (let attempt = 1; ; attempt++) {
    try { return await askOnce(agent, message, `${sessionId}-${agent}-${attempt}`); }
    catch (error) { if (error.final || attempt === 3) throw error; await wait(pause * attempt); }
  }
}
