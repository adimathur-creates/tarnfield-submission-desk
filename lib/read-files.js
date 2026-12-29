// Turns a submission's files into numbered lines, so every fact can point to the exact line it came from.
import ExcelJS from "exceljs";
import { extractTextItems, getDocumentProxy } from "unpdf";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

async function pdfLines(buffer) {
  const { items } = await extractTextItems(await getDocumentProxy(new Uint8Array(buffer)));
  return items.flatMap((page) => {
    const rows = new Map(); // text on the same height is one line
    for (const t of page) if (t.str.trim()) rows.set(Math.round(t.y), [...(rows.get(Math.round(t.y)) ?? []), t]);
    return [...rows].sort((a, b) => b[0] - a[0]).map(([, r]) => r.sort((a, b) => a.x - b.x).map((t) => t.str.trim()).join(" "));
  });
}

async function sheetLines(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const lines = [];
  wb.eachSheet((ws) => {
    const head = ws.getRow(1).values;
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const cells = head.map((h, i) => (i ? `${h}: ${row.getCell(i).text || "(blank)"}` : null)).filter(Boolean);
      lines.push(`Row ${n} | ` + cells.join(" | "));
    });
  });
  return lines;
}

export async function linesOf(name, buffer) {
  if (name.endsWith(".pdf")) return pdfLines(buffer);
  if (name.endsWith(".xlsx")) return sheetLines(buffer);
  return buffer.toString("utf8").split("\n").map((s) => s.trim()).filter(Boolean);
}

// Uploaded or sent files. Each one gets a fingerprint, so anyone can later prove which version was read.
export async function readFiles(files) {
  const docs = {}, documents = [];
  for (const { name, buffer } of files) {
    docs[name] = await linesOf(name, buffer);
    documents.push({ name, fingerprint: createHash("sha256").update(buffer).digest("hex") });
  }
  return { docs, documents };
}

export async function readFolder(dir) {
  const docs = {};
  for (const name of (await readdir(dir)).sort()) docs[name] = await linesOf(name, await readFile(path.join(dir, name)));
  return docs;
}

// The text the agents see: [application.pdf:4] Name: Delmar Print Works
export const asNumberedText = (docs) =>
  Object.entries(docs).flatMap(([doc, lines]) => lines.map((l, i) => `[${doc}:${i + 1}] ${l}`)).join("\n");
