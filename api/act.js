// A person quotes, declines, refers, reopens, or asks the broker for something.
import { deskId, guide, handle, openFile, personOf, post, store } from "../lib/server.js";
import { act } from "../lib/act.js";
export default handle(async (req) => {
  const body = post(req), desk = deskId(body.desk), person = personOf(body.person), { file } = await openFile(desk, body.id);
  await act({ desk, file, person, action: body.action, body, guide, store });
  return { ok: true };
});
