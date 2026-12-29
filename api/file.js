// One file in full: documents line by line, facts, checks, history. ?check=1 also works the record's fingerprints out again.
import { deskId, guide, handle, openFile, store } from "../lib/server.js";
export default handle(async (req) => {
  const desk = deskId(req.query.desk), { file } = await openFile(desk, req.query.id);
  return { ...file, guideVersion: guide.version, ...(req.query.check ? { firstBrokenLine: await store.check(desk) } : {}) };
});
