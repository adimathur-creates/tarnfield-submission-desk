// The inbox. Opens on the files this person can move forward today.
import { h, me, money, plural, tag, setPerson, freshDesk, say } from "./kit.js";

const ORDER = { quote: 0, check: 1, refer: 2, ask_broker: 3, decline: 4 }; // files that can be quoted go first: speed wins them
const done = (f) => f.state === "quoted" || f.state === "declined";
export function forMe(f, person, levels) {
  if (done(f) || f.state === "waiting") return false;
  if (person.role === "Assistant") return f.suggestion === "ask_broker" && f.state === "open";
  return f.seat === levels.findIndex((l) => l.role === person.role) && (f.suggestion !== "ask_broker" || f.state === "referred");
}
const STEPS = [
  ["joan", "file/01-delmar-print-works", "As Joan, open Delmar Print Works", "A building year is missing. Send the email, then add the broker's reply"],
  ["marcus", "file/01-delmar-print-works", "As Marcus, try to quote it", "At $18.4 million it is above his limit, so he has to refer it"],
  ["helen", "file/01-delmar-print-works", "As Helen, make the decision", "Click any fact to see the line it came from. Then give a reason"],
  ["nadia", "record/01-delmar-print-works", "As Nadia in compliance, read the record", "What was known, what was suggested, who decided and why"],
  ["marcus", "file/22-tillman-row", "Then open Tillman Row", "Two brokers each sent half of what may be one business. Apart, both halves fit an underwriter's limit"],
];
let view = "me";

export async function inbox(el, { desk, person, draw }) {
  const levels = desk.guide.authority.levels, mine = desk.files.filter((f) => forMe(f, person, levels));
  const views = { me: ["For me", mine], open: ["All open", desk.files.filter((f) => !done(f) && f.state !== "waiting")], waiting: ["Waiting for the broker", desk.files.filter((f) => f.state === "waiting")], done: ["Decided", desk.files.filter(done)] };
  if (person.role === "Compliance") delete views.me;
  if (!views[view]) view = "open";
  const rows = [...views[view][1]].sort((a, b) => (b.live ?? 0) - (a.live ?? 0) || ORDER[a.suggestion] - ORDER[b.suggestion]);
  const lead = person.role === "Compliance" ? "You can read every file and its record. You cannot change anything." : person.role === "Assistant" ? `${plural(mine.length, "file needs", "files need")} something from a broker.` : mine.length ? `${plural(mine.length, "file is", "files are")} ready for your decision.` : "Nothing is waiting for you.";
  const fresh = !desk.files.some((f) => f.last);
  const status = (f) => (f.state === "waiting" ? "Waiting for the broker" : f.state === "referred" ? `Referred to the ${levels[f.referredTo].role.toLowerCase()}` : done(f) ? `${f.state === "quoted" ? "Quoted" : "Declined"} by ${f.last.person}` : f.suggestion === "ask_broker" ? "Not asked yet" : levels[f.seat].role);

  el.innerHTML = `
    <div class="head"><div><h1>Inbox</h1><p class="quiet" style="margin:6px 0 0">${h(lead)} The sample inbox holds ${desk.files.length} submissions received on December 28, 2026.</p></div>
      <div class="row">${person.role === "Compliance" ? "" : `<a class="btn main" href="#/add">Add a submission</a>`}${fresh ? "" : `<button class="btn" id="fresh">Start with a fresh desk</button>`}</div></div>
    ${fresh ? `<section class="start"><h2>Five steps to see how it works</h2><ol>${STEPS.map(([who, to, title, why]) => `<li><button class="link" data-who="${who}" data-to="${to}">${h(title)}</button>. ${h(why)}.</li>`).join("")}</ol>
      <p class="quiet small" style="margin:12px 0 0">All companies, people and documents here are invented. This desk is your own copy, so try anything.</p></section>` : ""}
    <div class="tabs" role="tablist">${Object.entries(views).map(([k, [t, list]]) => `<button role="tab" aria-selected="${k === view}" data-view="${k}">${t} (${list.length})</button>`).join("")}</div>
    <div class="sheet">${rows.length ? `<table class="queue"><thead><tr><th>Business</th><th>What matters most</th><th class="num">Insured value</th><th>The guide suggests</th><th>Whose desk</th></tr></thead><tbody>
      ${rows.map((f) => `<tr data-open="${h(f.id)}"><td><a class="biz" href="#/file/${h(f.id)}">${h(f.insured)}</a><br><span class="small quiet">${h(f.summary.business)}. From ${h(f.broker)}</span></td>
        <td>${h(f.summary.main)}</td><td class="num">${money(f.total)}</td><td>${tag(f.suggestion)}</td><td class="small">${h(status(f))}</td></tr>`).join("")}</tbody></table>`
      : `<p class="empty">${{ me: "Nothing needs you right now. Look under All open, or change who you are working as.", open: "Every file is decided or waiting for a broker.", waiting: "No emails have been sent yet. Joan sends them from a file that has something missing.", done: "No decisions yet. Open a file and make one." }[view]}</p>`}</div>`;

  el.onclick = (e) => {
    const step = e.target.closest("[data-who]"), v = e.target.closest("[data-view]"), row = e.target.closest("[data-open]");
    if (step) { setPerson(step.dataset.who); location.hash = `#/${step.dataset.to}`; }
    else if (v) { view = v.dataset.view; draw(true); }
    else if (e.target.id === "fresh") { freshDesk(); say("Fresh desk. The old one is still kept under its own link"); draw(); }
    else if (row && !e.target.closest("a")) location.hash = `#/file/${row.dataset.open}`;
  };
}
