import type { drive_v3 } from "@googleapis/drive";
import { describe, expect, it, vi } from "vitest";
import { KnowledgeCache } from "../src/knowledge/cache";
import { DriveSource } from "../src/knowledge/drive";
import { FolderSource } from "../src/knowledge/folder";
import { MIME, parseDocument } from "../src/knowledge/parse";
import { silentLog } from "./helpers";

/** Builds a minimal one-page PDF, optionally containing a line of text. */
function pdf(text = ""): Buffer {
  const stream = text ? `BT /F1 12 Tf 20 100 Td (${text}) Tj ET` : "";
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let out = "%PDF-1.4\n";
  const offsets = objects.map((body, i) => {
    const offset = out.length;
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, "latin1");
}

describe("parseDocument", () => {
  it("extracts PDF text", async () => {
    const line = "Safety audits take two weeks and include a full written report.";
    expect((await parseDocument("a.pdf", MIME.pdf, pdf(line))).text).toBe(line);
  });

  it("keeps scanned PDFs intact for the model to read", async () => {
    const data = pdf();
    const doc = await parseDocument("scan.pdf", MIME.pdf, data);
    expect(doc.text).toBe("");
    expect(Buffer.from(doc.scannedPdf!, "base64").equals(data)).toBe(true);
  });
});

it("loads the bundled demo documents", async () => {
  const docs = await new FolderSource("knowledge").load();
  expect(docs.map((d) => d.name)).toEqual(["company.md", "services.csv"]);
});

describe("KnowledgeCache", () => {
  const doc = (text: string) => [{ name: "a", text }];

  it("loads once for concurrent callers", async () => {
    const load = vi.fn(async () => doc("v1"));
    const cache = new KnowledgeCache({ load }, silentLog);
    await Promise.all([cache.get(), cache.get()]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("serves the old copy while refreshing, and keeps it if that fails", async () => {
    let now = 0;
    const load = vi.fn(async () => doc("v1"));
    const cache = new KnowledgeCache({ load }, silentLog, () => now);
    await cache.get();

    now += 31 * 60_000;
    load.mockRejectedValueOnce(new Error("drive down"));
    expect((await cache.get()).text).toContain("v1");
    await new Promise((r) => setImmediate(r));

    now += 2 * 60_000;
    load.mockResolvedValueOnce(doc("v2"));
    expect((await cache.get()).text).toContain("v1");
    await new Promise((r) => setImmediate(r));
    expect((await cache.get()).text).toContain("v2");
  });

  it("fails loudly when nothing was ever loaded", async () => {
    const cache = new KnowledgeCache({ load: async () => { throw new Error("no access"); } }, silentLog);
    await expect(cache.get()).rejects.toThrow("no access");
  });
});

describe("DriveSource", () => {
  it("pages, exports Google Docs, and downloads only changed files", async () => {
    const pages = [
      { data: { nextPageToken: "2", files: [{ id: "1", name: "a.txt", mimeType: "text/plain", modifiedTime: "t1" }] } },
      { data: { files: [
        { id: "2", name: "Doc", mimeType: "application/vnd.google-apps.document", modifiedTime: "t1" },
        { id: "3", name: "clip.mp4", mimeType: "video/mp4", modifiedTime: "t1" },
      ] } },
    ];
    const list = vi.fn(async ({ pageToken }: { pageToken?: string }) => pages[pageToken ? 1 : 0]);
    const get = vi.fn(async () => ({ data: new TextEncoder().encode("plain").buffer }));
    const exportFile = vi.fn(async () => ({ data: new TextEncoder().encode("exported").buffer }));
    const drive = { files: { list, get, export: exportFile } } as unknown as drive_v3.Drive;
    const source = new DriveSource(drive, "folder", silentLog);

    expect((await source.load()).map((d) => d.text)).toEqual(["plain", "exported"]);
    await source.load();
    expect(get).toHaveBeenCalledTimes(1);

    pages[0]!.data.files[0]!.modifiedTime = "t2";
    get.mockRejectedValueOnce(new Error("network"));
    expect((await source.load()).map((d) => d.text)).toEqual(["plain", "exported"]);
    expect(get).toHaveBeenCalledTimes(2);
  });
});
