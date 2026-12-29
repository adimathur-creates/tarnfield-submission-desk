// Reads documents with the real agents, live. Used for new uploads, broker replies and "read again".
import { readFiles } from "./read-files.js";
import { read } from "./pipeline.js";

export const DAILY_LIMIT = Number(process.env.LIVE_RUNS_A_DAY ?? 40); // each run costs about 12 cents at Lyzr's list price
export const isLive = () => Boolean(process.env.LYZR_API_KEY && process.env.LYZR_READER_ID && process.env.LYZR_CHALLENGER_ID);
const stop = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

export function unpackUploads(list) {
  if (!Array.isArray(list) || !list.length) stop("Add at least one document");
  if (list.length > 8) stop("Eight documents at most");
  const files = list.map(({ name, base64 }) => {
    const clean = String(name).replace(/[^\w.-]+/g, "-").slice(-60);
    if (!/\.(pdf|xlsx|csv|txt)$/i.test(clean)) stop(`${clean}: use PDF, Excel (.xlsx), CSV or text files`);
    return { name: clean.toLowerCase(), buffer: Buffer.from(String(base64), "base64") };
  });
  if (new Set(files.map((f) => f.name)).size !== files.length) stop("Two documents have the same name");
  if (files.reduce((n, f) => n + f.buffer.length, 0) > 3_000_000) stop("Keep the documents under 3 MB in total");
  return files;
}

export async function readDocuments(files) {
  let out;
  try { out = await readFiles(files); } catch { stop("One of these files could not be opened. It may be damaged or locked with a password"); }
  for (const [name, lines] of Object.entries(out.docs)) if (!lines.length) stop(`${name} has no text in it. If it is a scan, this version cannot read it yet`);
  if (Object.values(out.docs).flat().length > 600) stop("These documents are too long for the demo. Keep them under 600 lines");
  return out;
}

export async function runAgents({ id, docs, desk, person, store, tryOut }) {
  if (!isLive()) stop("Live reading is not switched on. The sample files show saved replies from the same agents", 503);
  if ((await store.liveToday()) >= DAILY_LIMIT) stop("The demo has used today's live runs. Try again tomorrow, or use the sample files", 429);
  await store.add({ desk, file: id, kind: "live_run", person: person.name, role: person.role, data: {} });
  const r = await read({ id, docs }).catch(() => stop("The agents did not answer. Nothing was saved. Try again in a minute", 502));
  // Try the reply on the desk before saving it. A badly shaped one must never break the inbox for everyone on it.
  try { tryOut(r); } catch { stop("The agents answered in a form we could not use. Nothing was saved. Try again", 502); }
  return { facts: r.facts, second: r.second, unproven: r.unproven,
    readBy: { how: "live", at: new Date().toISOString(), runId: r.runId, agents: { reader: process.env.LYZR_READER_ID, challenger: process.env.LYZR_CHALLENGER_ID }, replies: r.steps } };
}
