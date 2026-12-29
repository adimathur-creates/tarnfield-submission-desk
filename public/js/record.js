// The record of one submission, and the list of every decision. Made for compliance and internal audit.
import { h, get, day, when, money, plural, tag, SAY, DID, deskLink, me, say } from "./kit.js";

const prints = (list) => list.map((x) => `<p class="small" style="margin:4px 0">${h(x.name)}<br><span class="print">${h(x.fingerprint)}</span></p>`).join("");
const known = (d) => `
  <h3 style="margin-top:14px">What was known</h3>
  <p class="small">${h(d.summary.business)}. ${money(d.total)} in total. Guide version ${h(d.guideVersion)}. Read by ${d.readBy.how === "live" ? `the agents, live on ${when(d.readBy.at)}` : `the agents on ${day(d.readBy.at)}`}.</p>
  <h3>What the guide suggested ${tag(d.suggestion)}</h3><ul class="small">${d.reasons.map((r) => `<li>${h(r)}</li>`).join("")}${d.recheck.map((r) => `<li>Marked for a person to check: ${h(r.what)}</li>`).join("")}${(d.settled ?? []).map((s) => `<li>Answered by ${h(s.person)}: ${h(s.item)}. ${h(s.reason)}</li>`).join("")}</ul>
  <details><summary>Documents and facts used</summary>${prints(d.documents)}<pre>${h(JSON.stringify(d.facts, null, 1))}</pre></details>`;

export async function record(el, { id }) {
  const f = await get("file", { id, check: 1 }), steps = f.history.filter((e) => e.kind !== "live_run");
  el.innerHTML = `<div class="narrow"><a class="noprint" href="#/file/${h(id)}">Back to the file</a>
    <h1 style="margin-top:12px">Record for ${h(f.facts.insured?.value ?? id)}</h1>
    <p class="quiet">Everything that happened to this submission, in order. Lines can be added, never changed or removed.</p>
    <div class="row noprint" style="margin:14px 0 22px"><button class="btn" id="print">Print or save as PDF</button><button class="btn" id="save">Download the full record</button><button class="btn" id="copy">Copy a link to this record</button></div>
    <section class="block"><h2>Has anything been altered?</h2><p style="margin:0">${f.firstBrokenLine == null ? "No. Every line on this desk still matches the fingerprint it was given when it was saved, and each line carries the fingerprint of the one before it." : `<span class="missing">Yes. Line ${h(f.firstBrokenLine)} does not match its fingerprint. Tell your administrator.</span>`}</p></section>
    <section class="block"><h2>Received on ${day(f.receivedOn)}</h2><p style="margin:0">From ${h(f.facts.broker?.value)}, with ${plural(f.arrivedWith, "document")}.</p></section>
    ${f.readings.map((r, i) => `<section class="block"><h2>${i ? "Read again by two agents" : "Read by two agents"}</h2><p class="quiet small">${r.readBy.how === "live" ? `Live, ${when(r.readBy.at)}` : `Saved replies from our run on ${day(r.readBy.at)}`}. ${plural(r.documents.length, "document")}. A fingerprint changes if even one character of the document changes.</p>
      ${prints(r.documents)}<details style="margin-top:12px"><summary>What each agent replied, word for word</summary>${r.readBy.replies.map((x) => { const a = r.readBy.agents[x.agent]; return `<p class="small" style="margin:12px 0 4px">${x.agent === "reader" ? "Reader" : "Second reader"}, Lyzr agent ${h(a.id ?? a)}${a.model ? `, ${h(a.model)}` : ""}</p><pre>${h(typeof x.reply === "string" ? x.reply : JSON.stringify(x.reply, null, 1))}</pre>`; }).join("")}</details></section>`).join("")}
    ${steps.map((e) => `<section class="block"><h2>${h(e.person)} ${e.kind === "asked_broker" ? `emailed ${h(e.data.to)}` : DID[e.kind]}${e.kind === "referred" ? ` to the ${h(e.data.to.toLowerCase())}` : ""}</h2><p class="quiet small">${h(e.role)}, ${when(e.at)}</p>
      ${e.data.reason ? `<p><b>Reason given:</b> ${h(e.data.reason)}</p>` : ""}${e.kind === "settled" ? `<p class="small">Item: ${h(e.data.item)}</p>` : ""}${e.kind === "corrected" ? `<p class="small">Changed ${h(e.data.label)} from ${h(e.data.from ?? "nothing")} to ${h(e.data.to)}</p>` : ""}
      ${e.data.checked?.length ? `<p class="small">Confirmed they looked at: ${e.data.checked.map(h).join("; ")}</p>` : ""}${e.data.followed === false ? `<p><b>This differs from the suggestion</b>, which was ${h(SAY[e.data.suggestion].toLowerCase())}.</p>` : ""}
      ${e.data.message ? `<p class="small">To ${h(e.data.to)}. Subject: ${h(e.data.subject)}</p><pre>${h(e.data.message)}</pre>` : ""}${e.kind === "sent_to_policy_system" ? `<p class="small">Reference ${h(e.data.reference)}</p>` : ""}
      ${e.data.summary ? known(e.data) : ""}<p class="print" style="margin:12px 0 0">Fingerprint of this line: ${h(e.print || "not kept in this test copy")}</p></section>`).join("") || `<section class="block"><p style="margin:0">Nobody has acted on this file yet. What a person does shows up here the moment they do it.</p></section>`}</div>`;
  el.querySelector("#print").onclick = () => { el.querySelectorAll("details").forEach((d) => (d.open = false)); print(); };
  el.querySelector("#copy").onclick = async () => { try { await navigator.clipboard.writeText(deskLink(`#/record/${id}`)); say("Link copied. Anyone with it can open this desk"); } catch { say(deskLink(`#/record/${id}`)); } };
  el.querySelector("#save").onclick = () => { const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([JSON.stringify({ desk: me.desk, ...f }, null, 2)], { type: "application/json" })), download: `record-${id}.json` }); a.click(); };
}

export async function decisions(el, { desk }) {
  const all = desk.decisions, final = all.filter((d) => d.kind !== "referred"), differ = final.filter((d) => !d.followed);
  el.innerHTML = `<h1>Decisions</h1><p style="margin-top:8px">${final.length ? `${plural(final.length, "decision")} so far. ${differ.length ? `${differ.length} went against the suggestion.` : "Nobody has gone against a suggestion yet."}` : "No decisions yet. They show up here as people make them."}</p>
    <p class="quiet">Watch both ends. Many disagreements mean the guide or the agents need work. None at all may mean people have stopped looking.</p>
    ${all.length ? `<div class="sheet scroll" style="padding:4px 16px;margin-top:18px"><table><thead><tr><th>When</th><th>Business</th><th>Decision</th><th>Who</th><th>Suggested</th><th>Reason</th></tr></thead><tbody>${[...all].reverse().map((d) => `<tr><td>${when(d.at)}</td><td><a href="#/record/${h(d.file)}">${h(d.insured)}</a></td><td>${{ quoted: "Quote", declined: "Decline", referred: "Refer" }[d.kind]}</td><td>${h(d.person)}, ${h(d.role.toLowerCase())}</td><td>${tag(d.suggestion)}${d.followed === false ? "<br><span class='small'>Decided otherwise</span>" : ""}</td><td>${h(d.reason)}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
}
