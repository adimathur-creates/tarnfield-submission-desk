// Shared by every address under /api: loads the inbox and the guide, and turns errors into plain sentences.
import { readFileSync } from "node:fs";
import { buildDesk } from "./desk.js";
import { store } from "./store.js";
import { personById } from "./people.js";

const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
export const guide = load("../guide/guide.json"), inbox = load("../data/inbox.json");
export { store };

const stop = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
export const deskId = (x) => (/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x ?? "") ? x : stop("This link has no valid desk in it"));
export const personOf = (id) => personById(id) ?? stop("Choose who you are first");
export async function openDesk(desk) { const events = await store.read(desk); return { events, files: buildDesk(inbox, events, guide) }; }
export async function openFile(desk, id) { const d = await openDesk(desk), file = d.files.find((f) => f.id === id); return file ? { ...d, file } : stop("There is no file with that name on this desk", 404); }

export const handle = (fn) => async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try { res.status(200).json(await fn(req)); }
  catch (e) { if (!e.status) console.error(e); res.status(e.status ?? 500).json({ error: e.status ? e.message : "Something went wrong on our side. Nothing was saved" }); }
};
export const post = (req) => (req.method === "POST" ? req.body ?? {} : stop("Use POST", 405));
