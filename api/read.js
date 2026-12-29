// Runs the agents: on a new submission, on a broker's reply, or on a sample again to prove it is not a recording.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { buildDesk } from "../lib/desk.js";
import { deskId, guide, handle, inbox, openFile, personOf, post, store } from "../lib/server.js";
import { whyNot } from "../lib/authority.js";
import { readDocuments, runAgents, unpackUploads } from "../lib/live.js";

const samples = JSON.parse(readFileSync(new URL("../data/sample-replies.json", import.meta.url)));
const stop = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

export default handle(async (req) => {
  const body = post(req), desk = deskId(body.desk), person = personOf(body.person);
  const tryOut = (id, receivedOn) => (r) => buildDesk([...inbox, { id: `${id}-try`, receivedOn, docs: {}, documents: [], ...r }], [], guide);
  const add = (file, kind, data) => store.add({ desk, file, kind, person: person.name, role: person.role, data });

  if (body.what === "new") {
    if (person.role === "Compliance") stop("Compliance can read everything and change nothing", 403);
    const id = `new-${randomUUID().slice(0, 8)}`, receivedOn = new Date().toISOString().slice(0, 10), got = await readDocuments(unpackUploads(body.files));
    await add(id, "added", { ...got, ...(await runAgents({ id, docs: got.docs, desk, person, store, tryOut: tryOut(id, receivedOn) })), receivedOn });
    return { id };
  }

  const { file } = await openFile(desk, body.id), action = body.what === "reread" ? "reread" : "reply";
  const no = whyNot(action, person, file, guide);
  if (no) stop(no, 403);
  if (action === "reread") {
    await add(file.id, "reread", await runAgents({ id: file.id, docs: file.docs, desk, person, store, tryOut: tryOut(file.id, file.receivedOn) }));
    return { id: file.id };
  }
  // The broker's reply joins the documents we already have, and the whole file is read again.
  if (file.state !== "waiting") stop("Nothing has been asked of this broker yet");
  if (body.sample) {
    const s = samples[file.id] ?? stop("There is no sample reply for this file");
    await add(file.id, "broker_replied", { from: file.facts.broker?.value, ...s });
  } else {
    const got = await readDocuments(unpackUploads(body.files));
    const clash = Object.keys(got.docs).find((n) => file.docs[n]);
    if (clash) stop(`There is already a document called ${clash}. Rename the new one, so the record keeps both`);
    const docs = { ...file.docs, ...got.docs };
    await add(file.id, "broker_replied", { from: file.facts.broker?.value, docs, documents: [...file.documents, ...got.documents], ...(await runAgents({ id: file.id, docs, desk, person, store, tryOut: tryOut(file.id, file.receivedOn) })) });
  }
  return { id: file.id };
});
