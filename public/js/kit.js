// Small helpers every screen uses.
const SAFE = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
// Everything from a broker passes through h(), so text in a document can never become code on the page.
export const h = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => SAFE[c]);
export const money = (n) => (n == null ? "" : "$" + Math.round(n).toLocaleString("en-US"));
export const day = (iso) => new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });
export const when = (iso) => new Date(iso).toLocaleString("en-US", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const SAY = { quote: "Quote", refer: "Refer", decline: "Decline", ask_broker: "Ask broker", check: "Check first" };
export const tag = (s) => `<span class="tag ${h(s)}">${SAY[s] ?? h(s)}</span>`;
export const DID = { added: "added this submission", reread: "ran the agents again", asked_broker: "emailed the broker", broker_replied: "added the broker's reply", corrected: "corrected a fact", settled: "marked an item as answered", referred: "referred it", quoted: "decided to quote", declined: "declined it", reopened: "reopened it", sent_to_policy_system: "sent the decision to the policy system" };

const keep = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
const fromLink = new URLSearchParams(location.search).get("desk");
export const me = { desk: fromLink ?? keep("desk") ?? crypto.randomUUID(), person: keep("person") ?? "marcus" };
keep("desk", me.desk);
export const setPerson = (id) => { me.person = id; keep("person", id); };
export const freshDesk = () => { me.desk = crypto.randomUUID(); keep("desk", me.desk); history.replaceState(null, "", location.pathname + location.hash); };
export const deskLink = (hash) => `${location.origin}/?desk=${me.desk}${hash}`;

async function call(path, options) {
  const res = await fetch(path, options).catch(() => { throw new Error("No connection. Check your internet and try again"); });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error ?? "Something went wrong. Nothing was saved"), { status: res.status });
  return body;
}
export const get = (name, more = {}) => call(`/api/${name}?${new URLSearchParams({ desk: me.desk, ...more })}`);
export const send = (name, body) => call(`/api/${name}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ desk: me.desk, person: me.person, ...body }) });
let timer;
export const say = (text) => { const n = document.getElementById("notice"); n.textContent = text; clearTimeout(timer); timer = setTimeout(() => (n.textContent = ""), 5000); };
export const toBase64 = (file) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done({ name: file.name, base64: r.result.split(",")[1] }); r.onerror = fail; r.readAsDataURL(file); });
