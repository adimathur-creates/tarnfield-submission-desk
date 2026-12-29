// One submission. What we found is on the left, the broker's own documents are on the right.
import { h, get, send, say, money, day, when, plural, tag, SAY, DID, toBase64 } from "./kit.js";

const BUILT = { frame: "Wood frame", joisted_masonry: "Brick walls, wood roof", non_combustible: "Steel", masonry_nc: "Masonry, steel roof", fire_resistive: "Fire resistive" };
const PERSON_CAN_SETTLE = ["R13", "R18", "R19", "R20"];
const show = (value, as) => (as === "money" ? money(value) : as === "yes" ? (value ? "Yes" : "No") : as === "built" ? BUILT[value] ?? value : as === "day" ? day(value) : as === "open" ? (value ? "Open" : "Closed") : value);
// A fact is a button. Press it and the line it came from is marked in the document.
const fact = (f, path, as, none) => (f?.value == null ? `<button class="src missing${none ? " quiet" : ""}" data-path="${path}">${none ?? "Not in the file"}</button>` : `<button class="src" data-path="${path}"${f.doc ? ` data-doc="${h(f.doc)}" data-line="${h(f.line)}" title="${h(f.doc)}, line ${h(f.line)}"` : ""}>${h(show(f.value, as))}</button>${f.corrected_by ? `<span class="rule">Corrected by ${h(f.corrected_by)}</span>` : ""}`);
const where = (x) => (x.doc && x.line ? ` <button class="src small" data-doc="${h(x.doc)}" data-line="${h(x.line)}">${h(x.doc)}, line ${h(x.line)}</button>` : "");

let action = null, openFor = "";

export async function file(el, { desk, person, id, draw }) {
  const f = await get("file", { id }), levels = desk.guide.authority.levels, level = levels.findIndex((l) => l.role === person.role), rules = desk.guide.rules, F = f.facts, C = f.checks;
  if (openFor !== id + person.id) { action = null; openFor = id + person.id; }
  const industry = ["accept", "refer", "decline"].map((k) => desk.guide.industries[k][F.industry?.value]).find(Boolean) ?? F.industry?.value;
  const closed = f.state === "quoted" || f.state === "declined", last = f.history.filter((e) => e.kind === f.state).at(-1);
  const reason = (text, rule, extra = "") => `<li>${h(text)}${extra}${rule ? `<span class="rule">${h(rule)}: ${h(rules[rule].text)}</span>` : ""}</li>`;
  const claims = F.claims_history?.claims ?? [];

  el.innerHTML = `
  <a href="#/inbox">Back to the inbox</a>
  <div class="head"><div><h1>${h(F.insured?.value ?? "Name missing")}</h1><p style="margin:7px 0 0">${h(f.summary.business)}</p></div>
    <div class="right"><div class="value">${money(C.total)}</div><span class="quiet small">total insured value, added up from ${plural((F.locations ?? []).length, "location")}</span></div></div>
  <div class="file"><div>
    ${closed ? `<section class="block"><h2>${f.state === "quoted" ? "Quoted" : "Declined"} by ${h(last.person)}, ${h(last.role.toLowerCase())}</h2><p>${h(last.data.reason)}</p>${last.data.suggestion !== f.suggestion ? `<p class="missing">Since this decision, something changed. The guide now suggests ${h(SAY[f.suggestion].toLowerCase())}. Look at it again.</p>` : ""}<a class="btn" href="#/record/${h(id)}">Open the record</a></section>` : ""}
    <section class="block"><h2>The guide suggests ${tag(f.suggestion)}</h2>
      <p class="quiet small" style="margin:0">${{ quote: `Nothing breaks a rule. ${h(levels[f.quoteLevel].role)} can quote it.`, refer: `It can only be quoted after a referral, by the ${h(levels[f.quoteLevel].role.toLowerCase())}${f.quoteLevel < levels.length - 1 ? " or above" : ""}.`, decline: "The guide says no to this kind of business. A person still decides.", ask_broker: "Something needed for a decision is missing or does not add up.", check: "No rule is broken, but our reading of the file needs a person's eyes first." }[f.suggestion]} These reasons come from the rules, not from AI.</p>
      <ul class="why">${[...C.mismatches.map((m) => reason(m)), ...C.blocking.map((b) => reason(`Needed: ${b.message}`, b.rule, !closed && level >= 0 && PERSON_CAN_SETTLE.includes(b.rule) ? ` <button class="link small" data-settle="${h(b.message)}">I have the answer to this</button>` : "")), ...C.flags.map((x) => reason(x.message, x.rule)), ...C.confirmLater.map((x) => reason(`Can wait until cover starts: ${x.message}`, x.rule))].join("") || "<li>Nothing is missing and no rule is broken.</li>"}
      ${f.settled.map((s) => `<li>Answered by ${h(s.person)}: ${h(s.item)}<span class="rule">${h(s.reason)}</span></li>`).join("")}</ul>
      ${C.related.length ? `<p style="margin:12px 0 0">Compare with ${C.related.map((r) => `<a href="#/file/${h(r.id)}">${h(r.insured)}</a>`).join(" and ")}.</p>` : ""}
      <div id="settle"></div>${level >= 0 && !closed && f.state !== "waiting" ? `<p style="margin:14px 0 0"><button class="btn" data-jump>Go to your decision</button></p>` : ""}</section>
    ${level >= 0 || person.role === "Compliance" ? "" : `<section class="block" id="decide"></section>`}
    ${f.recheck.length ? `<section class="block must"><h2>Check ${f.recheck.length === 1 ? "this" : "these"} yourself</h2><p class="quiet small">The second reader or our own checks found a reason not to trust the paperwork as it stands.</p><ul class="why">${f.recheck.map((r) => `<li>${h(r.what)}${where(r)}</li>`).join("")}</ul></section>` : ""}
    <section class="block"><h2>What the documents say</h2><p class="quiet small">Press any underlined fact to see the line it came from, or to correct it.</p>
      <dl class="facts"><dt>Business</dt><dd>${fact(F.insured, "insured")}</dd><dt>What they do</dt><dd>${fact(F.industry && { ...F.industry, value: industry }, "industry")}</dd><dt>Trading since</dt><dd>${fact(F.founded_year, "founded_year")}</dd><dt>Contact</dt><dd>${fact(F.contact, "contact")}</dd><dt>Broker</dt><dd>${fact(F.broker, "broker")}</dd><dt>Cover starts</dt><dd>${fact(F.start_date, "start_date", "day")}</dd><dt>Total they stated</dt><dd>${fact(F.stated_total, "stated_total", "money")}</dd></dl>
      <h3>Locations</h3><div class="scroll"><table><thead><tr><th>Place</th><th>Insured value</th><th>Built</th><th>Rewired</th><th>Construction</th><th>Sprinklers</th></tr></thead><tbody>${(F.locations ?? []).map((l, i) => `<tr><td>${fact(l.name, `locations.${i}.name`)}, ${fact(l.state, `locations.${i}.state`)}</td><td>${fact(l.insured_value, `locations.${i}.insured_value`, "money")}</td><td>${fact(l.year_built, `locations.${i}.year_built`)}</td><td>${fact(l.rewired_year, `locations.${i}.rewired_year`, "", "Not given")}</td><td>${fact(l.construction, `locations.${i}.construction`, "built")}</td><td>${fact(l.sprinklered, `locations.${i}.sprinklered`, "yes")}</td></tr>`).join("")}</tbody></table></div>
      <h3 style="margin-top:20px">Claims</h3>${F.claims_history ? `<p style="margin:6px 0">The claims history is in the name of ${fact(F.claims_history.insured, "claims_history.insured")}, was issued on ${fact(F.claims_history.issued_on, "claims_history.issued_on", "day")} and covers ${fact(F.claims_history.years_covered, "claims_history.years_covered")} years. The application states ${fact(F.claims_stated, "claims_stated")} ${F.claims_stated?.value === 1 ? "claim" : "claims"}.</p>
        ${claims.length ? `<div class="scroll"><table><thead><tr><th>Date</th><th>What happened</th><th>Amount</th><th>Status</th></tr></thead><tbody>${claims.map((c, i) => `<tr><td>${fact(c.date, `claims_history.claims.${i}.date`, "day")}</td><td>${fact(c.kind, `claims_history.claims.${i}.kind`)}</td><td>${fact(c.amount, `claims_history.claims.${i}.amount`, "money")}</td><td>${fact(c.open, `claims_history.claims.${i}.open`, "open")}</td></tr>`).join("")}</tbody></table></div>` : `<p>It lists no claims.</p>`}` : `<p class="missing">No claims history in the file.</p>`}</section>
    ${f.concerns.length ? `<section class="block"><h2>The second reader also noticed</h2><p class="quiet small">Written by an AI agent that read the same documents on its own. Useful questions, not rules. They do not change the suggestion.</p><ul class="why">${f.concerns.map((c) => `<li>${h(c.what)}${where(c)}<span class="rule">${h(c.why)}</span></li>`).join("")}</ul></section>` : ""}
    ${level >= 0 || person.role === "Compliance" ? `<section class="block" id="decide"></section>` : ""}
    <section class="block"><h2>What has happened so far</h2><ul class="past"><li><time>${day(f.receivedOn)}</time><br>Received from ${h(F.broker?.value)}. ${plural(f.arrivedWith, "document")}, read by two agents.</li>
      ${f.history.map((e) => `<li><time>${when(e.at)}</time><br>${h(e.person)} ${e.kind === "asked_broker" ? `emailed ${h(e.data.to)}` : DID[e.kind]}${e.kind === "referred" ? ` to the ${h(e.data.to.toLowerCase())}` : ""}${e.data.reason ? `. “${h(e.data.reason)}”` : ""}</li>`).join("")}</ul>
      <div class="row" style="margin-top:12px"><a class="btn" href="#/record/${h(id)}">Open the full record</a>${desk.live && person.role !== "Compliance" && !closed ? `<button class="btn" id="again">Read it again with the agents</button>` : ""}</div>
      <p class="quiet small" style="margin:10px 0 0">${f.readBy.how === "live" ? `Read live on ${when(f.readBy.at)}.` : `This sample shows the agents' real replies, saved when we ran them on ${day(f.readBy.at)}.`}</p></section>
  </div>
  <aside class="docs" aria-label="Documents"><div class="names" role="tablist">${Object.keys(f.docs).map((n) => `<button role="tab" data-tab="${h(n)}">${h(n)}</button>`).join("")}<button class="closer" data-close>Close</button></div><ol class="lines" tabindex="0"></ol>
    <div class="foot small" id="correct" hidden></div><div class="foot small" id="original"></div></aside></div>`;

  // The document pane
  const lines = el.querySelector(".lines"), pane = el.querySelector(".docs");
  const split = (l) => (/^Row \d+ \| /.test(l) ? `<span class="cells">${l.split(" | ").slice(1).map((c) => { const i = c.indexOf(": "); return `<span>${h(c.slice(0, i))}</span><span>${h(c.slice(i + 2))}</span>`; }).join("")}</span>` : `<span>${h(l)}</span>`);
  const openDoc = (name, line) => {
    if (!f.docs[name]) return;
    pane.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === name));
    lines.innerHTML = f.docs[name].map((l, i) => `<li${i + 1 === line ? ' class="on"' : ""}><span>${i + 1}</span>${split(l)}</li>`).join("");
    const base = name === "broker-reply.txt" ? "broker-replies" : "samples";
    el.querySelector("#original").innerHTML = f.live ? "The original stays with whoever uploaded it. We keep its text and fingerprint." : `<a href="/${base}/${h(id)}/${h(name)}" target="_blank" rel="noopener">Open the original document</a>`;
    const on = lines.querySelector(".on"); lines.scrollTop = on ? on.offsetTop - lines.offsetTop - 90 : 0;
  };
  const first = f.recheck[0]?.doc ? f.recheck[0] : { doc: ["broker-reply.txt", "email.txt"].find((n) => f.docs[n]) ?? Object.keys(f.docs)[0] };
  openDoc(first.doc, first.line);

  const why = (label) => `<label for="reason">${h(label)}</label><textarea id="reason" name="reason" rows="3" required minlength="10"></textarea>`;

  // Correcting a fact
  const LISTS = { industry: Object.entries({ ...desk.guide.industries.accept, ...desk.guide.industries.refer, ...desk.guide.industries.decline }), construction: Object.entries(BUILT), sprinklered: [["yes", "Yes"], ["no", "No"]], open: [["yes", "Open"], ["no", "Closed"]] };
  const correcting = (path, open) => {
    const spot = el.querySelector("#correct"), node = path.split(".").reduce((n, k) => n?.[k], F), key = path.split(".").at(-1), v = node?.value;
    spot.hidden = closed || person.role === "Compliance"; if (spot.hidden) return;
    if (!open) return (spot.innerHTML = `${v == null ? "The agents did not find this." : "Read it differently?"} <button class="link" data-correct="${h(path)}">${v == null ? "Add it" : "Correct it"}</button>`);
    const now = v === true ? "yes" : v === false ? "no" : v ?? "";
    spot.innerHTML = `<form data-act="correct" data-field="${h(path)}"><label for="value" style="margin-top:2px">The right value</label>${LISTS[key] ? `<select id="value" name="value" style="width:100%;padding:8px">${LISTS[key].map(([k, t]) => `<option value="${h(k)}"${k === now ? " selected" : ""}>${h(t)}</option>`).join("")}</select>` : `<input type="text" id="value" name="value" value="${h(now)}">`}${why("How do you know?")}<div class="row"><button class="btn main">Save the correction</button></div><p class="quiet" style="margin:8px 0 0">Both values stay on the record. Whoever decides will be asked to look at the change.</p><p class="bad" role="alert"></p></form>`;
    spot.querySelector("input, select").focus();
  };

  // The decision
  const box = el.querySelector("#decide");
  const deciding = () => {
    if (person.role === "Compliance") return (box.innerHTML = `<h2>Decision</h2><p>Compliance can read everything and change nothing. To look into this file, <a href="#/record/${h(id)}">open its record</a>.</p>`);
    if (closed) {
      box.innerHTML = level < 0 ? `<h2>Decided</h2><p>Only an underwriter can reopen a decision.</p>` : `<h2>Was this decision wrong?</h2><p>Reopening keeps the old decision on the record and adds your reason next to it.</p><form data-act="reopen">${why("Why are you reopening it?")}<div class="row"><button class="btn">Reopen this file</button></div></form>`;
      return;
    }
    const over = f.referredTo != null && level < f.referredTo ? `Referred to the ${levels[f.referredTo].role.toLowerCase()}` : null;
    const exception = C.flags.length || C.blocking.length;
    const can = {
      quote: over ?? (level < f.quoteLevel ? `${exception ? "An exception to the guide" : `Above your ${money(levels[level]?.max)} limit`}. Needs the ${levels[f.quoteLevel].role.toLowerCase()}` : null),
      refer: over ?? (level === levels.length - 1 ? "There is nobody above you" : null), decline: over, ask: null };
    const all = level < 0 ? ["ask"] : ["quote", "refer", "decline", "ask"], names = { quote: "Quote", refer: "Refer", decline: "Decline", ask: "Ask the broker" };
    if (level < 0 && f.state !== "waiting") action = "ask";
    if (f.state === "waiting") {
      box.innerHTML = `<h2>Waiting for ${h(F.broker?.value)}</h2><p>${h(f.history.filter((e) => e.kind === "asked_broker").at(-1).person)} emailed them ${when(f.history.filter((e) => e.kind === "asked_broker").at(-1).at)}. When the reply comes, add it here and the whole file is read again.</p>
        <div class="row">${id === "01-delmar-print-works" && !f.docs["broker-reply.txt"] ? `<button class="btn main" data-reply>Add the broker's reply (sample)</button>` : ""}${desk.live ? `<label class="btn">Upload what they sent<input type="file" id="reply" multiple accept=".pdf,.xlsx,.csv,.txt" hidden></label>` : id === "01-delmar-print-works" ? "" : `<span class="quiet small">Uploading a reply needs live reading, which is switched off. Delmar Print Works has a sample reply you can try.</span>`}</div><p class="bad" role="alert"></p>`;
      return;
    }
    const ask = f.email ?? { subject: `${F.insured?.value}: a question`, body: "Hello,\n\n\n\nRegards,\nTarnfield underwriting team" };
    const forms = {
      ask: `<form data-act="ask"><p class="quiet small" style="margin-top:12px">${f.email ? "Drafted from the missing items. Read it and change anything you like before you send it." : "Nothing is missing from this file, so write your own question."} In this demo no email leaves the desk.</p><label for="subject">Subject</label><input type="text" id="subject" name="subject" value="${h(ask.subject)}"><label for="message">Message to ${h(F.broker?.value)}</label><textarea id="message" name="message" rows="11">${h(ask.body)}</textarea><div class="row"><button class="btn main">Send to the broker</button></div></form>`,
      quote: `<form data-act="quote">${f.recheck.length ? `<h3 style="margin-top:16px">You were asked to check</h3>${f.recheck.map((r, i) => `<label class="tick"><input type="checkbox" name="checked" value="${i}"><span>I looked at this: ${h(r.what)}</span></label>`).join("")}` : ""}${f.suggestion !== "quote" ? `<p class="quiet small" style="margin-top:12px">The guide suggests ${h(SAY[f.suggestion].toLowerCase())}. You can decide otherwise. The record will show both.</p>` : ""}${why("Why are you happy to quote?")}<p class="quiet small" style="margin:6px 0 0">This approves the business for a quote. The price is still set in the policy system.</p><div class="row"><button class="btn main">Decide to quote</button></div></form>`,
      refer: `<form data-act="refer">${why(`What should the ${levels[Math.min(Math.max(level + 1, f.quoteLevel), levels.length - 1)].role.toLowerCase()} look at?`)}<div class="row"><button class="btn main">Refer to the ${h(levels[Math.min(Math.max(level + 1, f.quoteLevel), levels.length - 1)].role.toLowerCase())}</button></div></form>`,
      decline: `<form data-act="decline">${f.suggestion !== "decline" ? `<p class="quiet small" style="margin-top:12px">The guide suggests ${h(SAY[f.suggestion].toLowerCase())}. You can decide otherwise. The record will show both.</p>` : ""}${why("Why are you declining?")}<div class="row"><button class="btn main">Decline this submission</button></div></form>`,
    };
    box.innerHTML = `<h2>${level < 0 ? "Ask the broker" : `Your decision, ${h(person.name.split(" ")[0])}`}</h2>${level < 0 ? "" : `<div class="choices">${all.map((a) => `<button data-pick="${a}" aria-pressed="${action === a}"${can[a] ? " disabled" : ""}>${names[a]}${can[a] ? `<small>${h(can[a])}</small>` : ""}</button>`).join("")}</div>`}${action && !can[action] ? forms[action] : level < 0 ? "" : `<p class="quiet small" style="margin:10px 0 0">Nothing happens until you choose, give a reason and confirm.</p>`}<p class="bad" role="alert"></p>`;
  };
  deciding();

  const attempt = async (button, work, message, target = box.querySelector(".bad")) => {
    const old = button?.textContent; if (button) { button.disabled = true; button.textContent = message ?? "Saving"; }
    try { await work(); return true; }
    catch (e) { if (button) { button.disabled = false; button.textContent = old; } if (target) target.textContent = e.message + "."; else say(e.message); return false; }
  };
  const SAID = { quote: "Decision saved and sent to the policy system", decline: "Decision saved and sent to the policy system", refer: "Referred", ask: "Email marked as sent", reopen: "Reopened", settle: "Marked as answered", correct: "Corrected. The rules ran again" };

  el.onclick = async (e) => {
    const t = e.target, src = t.closest("[data-doc], [data-path]"), fix = t.closest("[data-correct]"), tab = t.closest("[data-tab]"), pick = t.closest("[data-pick]"), settle = t.closest("[data-settle]");
    if (src) { el.querySelectorAll(".src.on").forEach((x) => x.classList.remove("on")); src.classList.add("on"); pane.classList.add("show"); if (src.dataset.doc) openDoc(src.dataset.doc, Number(src.dataset.line)); el.querySelector("#correct").hidden = true; if (src.dataset.path) correcting(src.dataset.path); }
    else if (fix) correcting(fix.dataset.correct, true);
    else if (tab) openDoc(tab.dataset.tab);
    else if (t.closest("[data-jump]")) box.scrollIntoView({ block: "start" });
    else if (t.closest("[data-close]")) pane.classList.remove("show");
    else if (pick) { action = pick.dataset.pick; deciding(); box.querySelector("textarea, input")?.focus(); }
    else if (settle) { el.querySelector("#settle").innerHTML = `<form data-act="settle" data-item="${h(settle.dataset.settle)}"><h3 style="margin-top:16px">${h(settle.dataset.settle)}</h3>${why("What is the answer, and how do you know?")}<div class="row"><button class="btn main">Mark as answered</button></div><p class="bad" role="alert"></p></form>`; el.querySelector("#settle textarea").focus(); }
    else if (t.closest("[data-reply]")) { if (await attempt(t, () => send("read", { what: "reply", id, sample: true }), "Reading the file again")) { say("The reply is in and the file was read again"); draw(true); } }
    else if (t.id === "again") { if (await attempt(t, () => send("read", { what: "reread", id }), "The agents are reading. This takes up to a minute", null)) { say("Read again, live"); draw(true); } }
  };
  el.onchange = async (e) => {
    if (e.target.id !== "reply" || !e.target.files.length) return;
    const files = await Promise.all([...e.target.files].map(toBase64)); say("The agents are reading the whole file again. This takes up to a minute");
    if (await attempt(null, () => send("read", { what: "reply", id, files }))) { say("The reply is in and the file was read again"); draw(true); }
  };
  el.onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target, data = new FormData(form), act = form.dataset.act;
    const ok = await attempt(form.querySelector(".btn"), () => send("act", { id, action: act, stamp: f.stamp, reason: data.get("reason"), subject: data.get("subject"), message: data.get("message"), item: form.dataset.item, path: form.dataset.field, value: data.get("value"), checked: data.getAll("checked").map(Number) }), "Saving", form.querySelector(".bad") ?? box.querySelector(".bad"));
    if (ok) { action = null; say(SAID[act]); draw(true); }
  };
}
