// The simpler screens: policy system, guide, tests, value, and adding a submission.
import { h, money, when, plural, tag, send, toBase64, say, SAY } from "./kit.js";

export async function policy(el, { desk }) {
  el.innerHTML = `<h1>Policy system</h1><p style="margin-top:8px">A stand-in for Tarnfield's own system. It shows what the desk would write there: one line, only after a person has decided.</p>
    ${desk.policySystem.length ? `<div class="sheet scroll" style="padding:4px 16px;margin-top:18px"><table><thead><tr><th>Reference</th><th>Business</th><th>Broker</th><th>Total insured value</th><th>Cover starts</th><th>Decision</th><th>Decided by</th></tr></thead><tbody>${desk.policySystem.map((p) => `<tr><td>${h(p.reference)}</td><td><a href="#/record/${h(p.file)}">${h(p.insured)}</a></td><td>${h(p.broker)}</td><td>${money(p.total_insured_value)}</td><td>${h(p.start_date)}</td><td>${p.decision === "quoted" ? "Quote" : "Decline"}</td><td>${h(p.decided_by)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="sheet empty" style="margin-top:18px">Empty, because nobody has decided anything yet. The agents cannot write here.</div>`}`;
}

export async function guide(el, { desk }) {
  const g = desk.guide, kinds = (k) => Object.values(g.industries[k]).map((x) => `<li>${h(x)}</li>`).join("");
  el.innerHTML = `<div class="narrow"><h1>Appetite guide</h1><p style="margin-top:8px">Version ${h(g.version)}. Tarnfield's real guide is 22 pages, so this is our own short version. Each rule says whether Dana Whitfield told us or we assumed it. An underwriter should correct the assumed ones first.</p><p><a href="/appetite-guide.pdf" target="_blank" rel="noopener">Open it as a PDF</a></p>
    <section class="block"><h2>Who can quote</h2><p style="margin:0">Underwriter up to ${money(g.authority.levels[0].max)}. Senior underwriter up to ${money(g.authority.levels[1].max)}. Above that, the Chief Underwriting Officer. Any exception to the guide is referred, whatever its size.</p></section>
    <section class="block"><div class="sums"><div><h3>We accept</h3><ul>${kinds("accept")}</ul></div><div><h3>We refer</h3><ul>${kinds("refer")}</ul></div><div><h3>We decline</h3><ul>${kinds("decline")}</ul></div></div><p style="margin:8px 0 0">States we write: ${g.states.accept.join(", ")}. Referred: ${g.states.refer.join(", ")}.</p></section>
    <section class="block scroll"><h2>Rules</h2><table><tbody>${Object.entries(g.rules).map(([k, r]) => `<tr><td>${k}</td><td>${h(r.text)}</td><td>${r.source === "client" ? "Dana told us" : "We assumed"}</td></tr>`).join("")}</tbody></table></section></div>`;
}

export async function tests(el) {
  const all = await (await fetch("/data/tests.json")).json(), part = (s) => all.filter((t) => t.set === s);
  const table = (rows) => `<div class="scroll"><table><thead><tr><th>File</th><th>What it tests</th><th>Right answer</th>${rows.some((t) => t.first) ? "<th>First run</th>" : ""}<th>Now</th></tr></thead><tbody>${rows.map((t) => `<tr><td><a href="#/file/${h(t.id)}">${h(t.name)}</a></td><td>${h(t.trap)}</td><td>${tag(t.want)}</td>${t.first ? `<td>${t.first.right ? "Right" : `<span class="missing">Wrong: ${h(SAY[t.first.got].toLowerCase())}</span>`}</td>` : ""}<td>${t.now?.right ? "Right" : `<span class="missing">Wrong</span>`}</td></tr>`).join("")}</tbody></table></div>`;
  const right = (rows, k) => rows.filter((r) => r[k]?.right).length, one = part("attack one"), two = part("attack two");
  el.innerHTML = `<h1>Tests</h1><p style="margin-top:8px">The right answers were written down and locked before the agents saw the attack files. The first scores are kept here, including the bad ones. Each answer is for the moment that file arrived. In the inbox, some have changed since, because a related file came in later.</p>
    <section class="block" style="margin-top:18px"><h2>Attack one: ${right(one, "first")} of ${one.length} right the first time</h2><p>We tried to fool the desk with five tricks. All five got through. The only file it got right was the honest-looking half of a split business.</p>${table(one)}</section>
    <section class="block"><h2>Attack two: ${right(two, "first")} of ${two.length} right the first time</h2><p>After fixing what broke, we played the same five tricks again with new files, plus files that only look suspicious. All five were caught. The one miss was a false alarm: two readers used different words for the same harmless trade.</p>${table(two)}</section>
    <section class="block"><h2>Everyday files: ${right(part("everyday"), "now")} of ${part("everyday").length} right</h2><p>Treat this score with care. The agents' instructions were improved using these same files, so it says less than the attack scores.</p>${table(part("everyday"))}</section>
    <section class="block narrow"><h2>What these tests do not prove</h2><ul><li>All ${all.length} files are invented. Real broker paperwork is messier.</li><li>The same team wrote the attacks and the fixes.</li><li>Scanned documents are not read yet. The desk says so instead of guessing.</li><li>The first half of a split business looks clean until the second half arrives. When it does, both files change.</li></ul><p>Before Tarnfield relies on this, run it beside the assistants on 200 real past submissions and compare.</p></section>`;
}

export async function value(el) {
  const ask = [["n", "Submissions a month", 1200, "From Dana"], ["now", "Minutes per submission today", 45, "Dana's estimate"], ["then", "Minutes per submission with the desk", 15, "Our guess. Measure it in the first two weeks"], ["quoted", "Share that get a quote (%)", 33, "From Dana"], ["won", "Share of quotes won (%)", 25, "From Dana"], ["gain", "Extra points of win rate from answering faster", 1, "Unknown. Start low"], ["premium", "Average yearly premium ($)", "", "Dana did not have this. Add yours"], ["cost", "Agent cost per submission ($)", 0.12, "Two runs at Lyzr's list price of about $0.06"]];
  el.innerHTML = `<h1>What it could be worth</h1><p style="margin-top:8px">Change any number. The ones we do not know are marked, and nothing here is a promise.</p>
    <section class="block" style="margin-top:18px"><form class="sums">${ask.map(([k, t, v, note]) => `<div><label for="${k}">${t}</label><input type="number" id="${k}" min="0" step="any" value="${v}"><p class="quiet small" style="margin:4px 0 0">${note}</p></div>`).join("")}</form></section><section class="block"><div class="sums" id="out"></div></section>
    <p class="quiet">Hours are not the main prize. Brokers send the same business to several insurers and the first answer comes after three working days. About 45 minutes of that is an assistant reading. Dana has no figures for where the rest goes, so measure that first. The desk puts files that can be quoted at the top and asks for missing items the same day.</p>`;
  const work = () => {
    const x = Object.fromEntries(ask.map(([k]) => [k, Number(el.querySelector("#" + k).value) || 0])), saved = (x.n * (x.now - x.then)) / 60, more = x.n * 12 * (x.quoted / 100) * (x.gain / 100);
    const cell = (big, small) => `<div class="result"><b>${big}</b>${small}</div>`, n = (v) => Math.round(v).toLocaleString("en-US");
    el.querySelector("#out").innerHTML = cell(`${n((x.n * x.now) / 60)} hours`, "a month spent preparing files today") + cell(`${n(saved)} hours`, "a month given back to the nine assistants") + cell(money(x.n * x.cost), "a month for the agents") + cell(`${n(more)} policies`, "more a year at that win rate") + (x.premium ? cell(money(more * x.premium), "in extra yearly premium") : cell("Not known", "extra yearly premium, until you add an average"));
  };
  el.oninput = work; el.querySelector("form").onsubmit = (e) => e.preventDefault(); work();
}

export async function add(el, { desk, person }) {
  const names = ["application.pdf", "schedule.xlsx", "claims-history.pdf", "email.txt"];
  el.innerHTML = `<div class="narrow"><h1>Add a submission</h1><p style="margin-top:8px">Add what the broker sent: the application, the schedule, the claims history and the email. Two agents read it live and it joins your inbox.</p>
    ${person.role === "Compliance" ? "<p>Compliance can read everything and change nothing.</p>" : desk.live ? `<section class="block"><form><label for="docs">Documents (PDF with text, .xlsx, .csv or .txt, up to 3 MB together)</label><input type="file" id="docs" multiple accept=".pdf,.xlsx,.csv,.txt" required><div class="row"><button class="btn main">Read this submission</button></div><p class="bad" role="alert"></p></form></section><p class="quiet small">Do not upload real customer documents. This is a public demo.</p>` : `<section class="block"><h2>Live reading is switched off</h2><p style="margin:0">The agents need a Lyzr key that has not been added to this copy. The 34 sample files show the same agents' real replies, so you can try everything else.</p></section>`}
    <h2 style="margin-top:26px">Need something to upload?</h2><p>These four files are a submission the agents were never tested on. Read them yourself first and see if the desk finds the same two problems.</p><ul>${names.map((n) => `<li><a href="/try-it/${n}" download>${n}</a></li>`).join("")}</ul></div>`;
  const form = el.querySelector("form"); if (!form) return;
  form.onsubmit = async (e) => {
    e.preventDefault(); const b = form.querySelector("button"), old = b.textContent; b.disabled = true; b.textContent = "The agents are reading. This takes up to a minute"; form.querySelector(".bad").textContent = "";
    try { const { id } = await send("read", { what: "new", files: await Promise.all([...form.querySelector("#docs").files].map(toBase64)) }); say("Read and added to your inbox"); location.hash = `#/file/${id}`; }
    catch (x) { form.querySelector(".bad").textContent = x.message + "."; b.disabled = false; b.textContent = old; }
  };
}
