// ─────────────────────────────────────────────────────────────────────────────
// Google Drive knowledge base service
//
// Downloads all files from a shared Drive folder:
//   - Word (.docx)  → text extracted with mammoth
//   - Excel (.xlsx) → text extracted with xlsx
//   - PDF           → kept as raw base64 (Gemini reads PDFs natively)
//   - Plain text    → decoded directly
//
// Requires two environment variables:
//   GOOGLE_DRIVE_FOLDER_ID       – folder ID from the Drive share link
//   GOOGLE_SERVICE_ACCOUNT_JSON  – full service account JSON as one line
//
// Share the Drive folder with the service account email as "Viewer".
// ─────────────────────────────────────────────────────────────────────────────

import { google } from "googleapis";
import mammoth from "mammoth";
import * as XLSX from "xlsx";

export interface DriveContent {
  /** Extracted text from Word / Excel / plain-text files */
  textContent: string;
  /** PDFs as base64 strings so Gemini can read them natively */
  pdfParts: { name: string; base64: string }[];
}

let cache: DriveContent | null = null;
let cacheExpiry = 0;
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

function getAuth() {
  const credentials = JSON.parse(
    process.env.GOOGLE_SERVICE_ACCOUNT_JSON as string
  );
  return new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/drive.readonly"],
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function listFiles(drive: any, folderId: string) {
  const res = await drive.files.list({
    q: `'${folderId}' in parents and trashed = false`,
    fields: "files(id, name, mimeType)",
    pageSize: 100,
  });
  return (res.data.files ?? []) as { id: string; name: string; mimeType: string }[];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function downloadBuffer(drive: any, fileId: string): Promise<Buffer> {
  const res = await drive.files.get(
    { fileId, alt: "media" },
    { responseType: "arraybuffer" }
  );
  return Buffer.from(res.data as ArrayBuffer);
}

export async function getKnowledgeBase(): Promise<DriveContent> {
  if (cache !== null && Date.now() < cacheExpiry) return cache;

  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
  const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;

  if (!folderId || !serviceAccountJson) {
    return { textContent: "", pdfParts: [] };
  }

  try {
    const auth = getAuth();
    const drive = google.drive({ version: "v3", auth });
    const files = await listFiles(drive, folderId);
    console.log(`[Drive] Found ${files.length} file(s)`);

    const textParts: string[] = [];
    const pdfParts: { name: string; base64: string }[] = [];

    for (const file of files) {
      try {
        const buffer = await downloadBuffer(drive, file.id);

        // PDF — let Gemini read it natively as base64
        if (file.mimeType === "application/pdf") {
          pdfParts.push({ name: file.name, base64: buffer.toString("base64") });
          console.log(`[Drive] Loaded PDF: ${file.name}`);
          continue;
        }

        // Word (.docx)
        if (
          file.mimeType ===
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ) {
          const result = await mammoth.extractRawText({ buffer });
          textParts.push(`[Document: ${file.name}]\n${result.value.trim()}`);
          console.log(`[Drive] Loaded Word doc: ${file.name}`);
          continue;
        }

        // Excel (.xlsx / .xls)
        if (
          file.mimeType ===
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
          file.mimeType === "application/vnd.ms-excel"
        ) {
          const wb = XLSX.read(buffer);
          const parts = [`[Document: ${file.name}]`];
          for (const sheetName of wb.SheetNames) {
            parts.push(
              `Sheet "${sheetName}":\n${XLSX.utils.sheet_to_csv(wb.Sheets[sheetName])}`
            );
          }
          textParts.push(parts.join("\n"));
          console.log(`[Drive] Loaded Excel: ${file.name}`);
          continue;
        }

        // Plain text
        if (file.mimeType === "text/plain") {
          textParts.push(`[Document: ${file.name}]\n${buffer.toString("utf-8").trim()}`);
          console.log(`[Drive] Loaded text file: ${file.name}`);
          continue;
        }

        console.log(`[Drive] Skipping unsupported type: ${file.name} (${file.mimeType})`);
      } catch (err: any) {
        console.warn(`[Drive] Could not load "${file.name}": ${err?.message ?? err}`);
      }
    }

    cache = {
      textContent: textParts.join("\n\n---\n\n"),
      pdfParts,
    };
    cacheExpiry = Date.now() + CACHE_TTL;
    console.log(
      `[Drive] Knowledge base ready — ${textParts.length} text doc(s), ${pdfParts.length} PDF(s)`
    );
    return cache;
  } catch (err: any) {
    console.error("[Drive] Failed to load knowledge base:", err?.message ?? err);
    return { textContent: "", pdfParts: [] };
  }
}
