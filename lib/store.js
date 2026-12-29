// Where the record is kept: one table in Supabase that can be added to but never changed. See database/record.sql.
// The key below is Supabase's public key. It can only call four functions, and needs a desk's random id to see anything.
const URL_ = process.env.SUPABASE_URL ?? "https://fbwfxbubrxpbfzwmbhrk.supabase.co";
const KEY = process.env.SUPABASE_PUBLIC_KEY ?? "sb_publishable_6lYpdTHtU13mb96w58xhHg_g65qVUTr";

async function call(fn, body) {
  const down = () => { throw Object.assign(new Error("The record cannot be reached right now. Nothing was saved"), { status: 503 }); };
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { "Content-Type": "application/json", apikey: KEY }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) }).catch(down);
  if (!res.ok) { console.error(fn, res.status, await res.text()); down(); }
  return res.json();
}

// For tests and for working on a laptop without a database. Nothing is kept after it stops.
const memory = [];
const local = {
  read: async (desk) => memory.filter((e) => e.desk === desk),
  add: async (e) => { const row = { id: memory.length + 1, at: new Date().toISOString(), before: "", print: "", ...e }; memory.push(row); return row; },
  check: async () => null,
  liveToday: async () => memory.filter((e) => e.kind === "live_run").length,
};

export const store = process.env.STORE === "memory" ? local : {
  read: (desk) => call("tarnfield_read", { p_desk: desk }),
  add: (e) => call("tarnfield_add", { p_desk: e.desk, p_file: e.file, p_kind: e.kind, p_person: e.person, p_role: e.role, p_data: e.data ?? {} }),
  check: (desk) => call("tarnfield_check", { p_desk: desk }),
  liveToday: () => call("tarnfield_live_today", {}),
};
