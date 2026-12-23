import type { Line, Pages } from "./parsers";

/** pdf.js is large, so it loads only when a file is dropped. Nothing leaves the browser. */
export async function readPdf(file: File): Promise<Pages> {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise.catch((error: unknown) => {
    const locked = error instanceof Error && error.name === "PasswordException";
    throw new Error(locked ? "This PDF has a password. Save a copy without one, then add it again." : "This PDF can't be opened.");
  });
  const pages: Pages = [];
  for (let number = 1; number <= doc.numPages; number += 1) {
    const content = await (await doc.getPage(number)).getTextContent();
    const lines: Array<Line> = [];
    for (const item of content.items) {
      if (!("str" in item) || !item.str.trim()) {continue;}
      const y = item.transform[5];
      let line = lines.find((row) => Math.abs(row.y - y) < 2);
      if (!line) {
        line = { y, c: [] };
        lines.push(line);
      }
      line.c.push({ x: Math.round(item.transform[4]), s: item.str.trim() });
    }
    for (const line of lines) {line.c.sort((a, b) => a.x - b.x);}
    pages.push(lines.sort((a, b) => b.y - a.y));
  }
  await doc.loadingTask.destroy();
  return pages;
}
