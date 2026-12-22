import mammoth from "mammoth";
import readXlsxFile from "read-excel-file/node";
import { extractText } from "unpdf";
import type { KnowledgeDocument } from "./types";

export const MIME = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  text: "text/plain",
  markdown: "text/markdown",
  csv: "text/csv",
} as const;

/** A PDF averaging fewer characters per page than this is treated as a scan. */
const MIN_CHARS_PER_PAGE = 40;

export const isSupported = (mimeType: string): boolean =>
  (Object.values(MIME) as string[]).includes(mimeType);

export async function parseDocument(name: string, mimeType: string, data: Buffer): Promise<KnowledgeDocument> {
  switch (mimeType) {
    case MIME.pdf: {
      // The PDF reader takes ownership of the bytes it is given, so pass a copy.
      const { text, totalPages } = await extractText(new Uint8Array(data), { mergePages: true });
      return text.trim().length < MIN_CHARS_PER_PAGE * totalPages
        ? { name, text: "", scannedPdf: data.toString("base64") }
        : { name, text: text.trim() };
    }
    case MIME.docx:
      return { name, text: (await mammoth.extractRawText({ buffer: data })).value.trim() };
    case MIME.xlsx: {
      const sheets = await readXlsxFile(data);
      const text = sheets.map(({ sheet, data: rows }) =>
        [`Sheet: ${sheet}`, ...rows.map((row) => row.map(formatCell).join(" | "))].join("\n")
      );
      return { name, text: text.join("\n\n") };
    }
    case MIME.text:
    case MIME.markdown:
    case MIME.csv:
      return { name, text: data.toString("utf8").trim() };
    default:
      throw new Error(`Unsupported file type: ${mimeType}`);
  }
}

const formatCell = (cell: unknown): string =>
  cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? "");
