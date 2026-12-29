// Runs the desk on a laptop: npm run dev, then open http://localhost:3000. On Vercel this file is not used.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const TYPES = { html: "text/html", js: "text/javascript", css: "text/css", json: "application/json", pdf: "application/pdf", woff2: "font/woff2", txt: "text/plain" };
createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"), api = /^\/api\/(desk|file|act|read)$/.exec(url.pathname);
  res.status = (n) => { res.statusCode = n; return res; };
  res.json = (x) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(x)); };
  if (api) {
    let raw = ""; for await (const part of req) raw += part;
    req.query = Object.fromEntries(url.searchParams); req.body = raw ? JSON.parse(raw) : {};
    return (await import(`../api/${api[1]}.js`)).default(req, res);
  }
  const path = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  if (path.includes("..")) return res.status(400).end();
  try { const body = await readFile(new URL(`../public${path}`, import.meta.url)); res.setHeader("Content-Type", TYPES[path.split(".").at(-1)] ?? "application/octet-stream"); res.end(body); }
  catch { res.status(404).end("Not found"); }
}).listen(process.env.PORT ?? 3000, () => console.log("http://localhost:" + (process.env.PORT ?? 3000)));
