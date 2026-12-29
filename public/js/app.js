// Starts the app, draws the top bar and picks the screen from the address.
import { h, me, get, setPerson } from "./kit.js";
import { inbox } from "./inbox.js";
import { file } from "./file.js";
import { record, decisions } from "./record.js";
import { add, guide, policy, tests, value } from "./pages.js";

const SCREENS = { inbox, file, record, decisions, policy, tests, value, guide, add };
const NAV = [["inbox", "Inbox"], ["decisions", "Decisions"], ["policy", "Policy system"], ["guide", "Guide"], ["tests", "Tests"], ["value", "Value"]];
const main = document.getElementById("main"), top = document.getElementById("top");
let turn = 0;

export async function draw(keepPlace) {
  const [, name = "inbox", id] = /^#\/(\w+)\/?(.*)$/.exec(location.hash) ?? [], mine = ++turn;
  try {
    const desk = await get("desk");
    if (mine !== turn) return; // the person has already moved on
    const person = desk.people.find((p) => p.id === me.person) ?? desk.people[1];
    top.innerHTML = `<div class="bar"><a class="name" href="#/inbox">Tarnfield submission desk</a>
      <nav aria-label="Main">${NAV.map(([k, t]) => `<a href="#/${k}"${k === name || (name === "file" && k === "inbox") ? ' aria-current="page"' : ""}>${t}</a>`).join("")}<a href="/about.html">About</a></nav>
      <label class="who"><span>Working as</span><select id="person" aria-label="Working as">${desk.people.map((p) => `<option value="${p.id}"${p.id === person.id ? " selected" : ""}>${h(p.name)}, ${h(p.role.toLowerCase())}</option>`).join("")}</select></label></div>`;
    document.getElementById("person").onchange = (e) => { setPerson(e.target.value); draw(true); };
    const place = scrollY;
    const box = document.createElement("div");
    if (desk.trouble) box.innerHTML = `<p class="trouble">${h(desk.trouble)}</p>`;
    const body = document.createElement("div"); box.append(body);
    await (SCREENS[name] ?? inbox)(body, { desk, person, id: decodeURIComponent(id ?? ""), draw });
    if (mine !== turn) return;
    main.replaceChildren(box);
    document.title = `${body.querySelector("h1")?.textContent ?? "Inbox"} | Tarnfield submission desk`;
    scrollTo(0, keepPlace ? place : 0);
  } catch (e) {
    console.error(e);
    main.innerHTML = `<h1>The desk did not open</h1><p>${h(e.message)}</p><button class="btn">Try again</button>`;
    main.querySelector("button").onclick = () => draw();
  }
}
addEventListener("hashchange", () => draw());
draw();
