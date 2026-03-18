"use strict";
// ─────────────────────────────────────────────────────────────────────────────
// Google Drive knowledge base service
//
// Reads all PDF, Word (.docx), and Excel (.xlsx) files from a shared Google
// Drive folder, extracts their text, and returns it as one combined string
// that Gemini uses as context when answering customer questions.
//
// Requires two environment variables:
//   GOOGLE_DRIVE_FOLDER_ID   – the folder ID from the Drive share link
//   GOOGLE_SERVICE_ACCOUNT_JSON – the full service account JSON (as a string)
//
// Setup: share the Drive folder with the service account email as "Viewer".
// ─────────────────────────────────────────────────────────────────────────────
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getKnowledgeBase = getKnowledgeBase;
const googleapis_1 = require("googleapis");
// pdf-parse uses CommonJS default export; import it this way to keep TypeScript happy
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require("pdf-parse");
const mammoth_1 = __importDefault(require("mammoth"));
const XLSX = __importStar(require("xlsx"));
let cachedContent = null;
let cacheExpiry = 0;
const CACHE_TTL = 30 * 60 * 1000; // refresh every 30 minutes
function getAuth() {
    const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    const credentials = JSON.parse(raw);
    return new googleapis_1.google.auth.GoogleAuth({
        credentials,
        scopes: ["https://www.googleapis.com/auth/drive.readonly"],
    });
}
async function listFiles(
// eslint-disable-next-line @typescript-eslint/no-explicit-any
drive, folderId) {
    const res = await drive.files.list({
        q: `'${folderId}' in parents and trashed = false`,
        fields: "files(id, name, mimeType)",
        pageSize: 100,
    });
    return res.data.files ?? [];
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function downloadBuffer(drive, fileId) {
    const res = await drive.files.get({ fileId, alt: "media" }, { responseType: "arraybuffer" });
    return Buffer.from(res.data);
}
async function extractText(buffer, mimeType, name) {
    // PDF
    if (mimeType === "application/pdf") {
        const data = await pdfParse(buffer);
        return `[Document: ${name}]\n${data.text.trim()}`;
    }
    // Word (.docx)
    if (mimeType ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
        const result = await mammoth_1.default.extractRawText({ buffer });
        return `[Document: ${name}]\n${result.value.trim()}`;
    }
    // Excel (.xlsx / .xls)
    if (mimeType ===
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
        mimeType === "application/vnd.ms-excel") {
        const wb = XLSX.read(buffer);
        const parts = [`[Document: ${name}]`];
        for (const sheetName of wb.SheetNames) {
            const ws = wb.Sheets[sheetName];
            parts.push(`Sheet "${sheetName}":\n${XLSX.utils.sheet_to_csv(ws)}`);
        }
        return parts.join("\n");
    }
    // Plain text files
    if (mimeType === "text/plain") {
        return `[Document: ${name}]\n${buffer.toString("utf-8").trim()}`;
    }
    // Unsupported type — skip
    console.log(`[Drive] Skipping unsupported file type: ${name} (${mimeType})`);
    return "";
}
async function getKnowledgeBase() {
    // Return cached content if still fresh
    if (cachedContent !== null && Date.now() < cacheExpiry) {
        return cachedContent;
    }
    const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID;
    const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
    if (!folderId || !serviceAccountJson) {
        // Drive not configured — AI will answer without specific company docs
        return "";
    }
    try {
        const auth = getAuth();
        const drive = googleapis_1.google.drive({ version: "v3", auth });
        const files = await listFiles(drive, folderId);
        console.log(`[Drive] Found ${files.length} file(s) in folder`);
        const parts = [];
        for (const file of files) {
            try {
                const buffer = await downloadBuffer(drive, file.id);
                const text = await extractText(buffer, file.mimeType, file.name);
                if (text)
                    parts.push(text);
            }
            catch (err) {
                console.warn(`[Drive] Could not parse "${file.name}": ${err?.message ?? err}`);
            }
        }
        cachedContent = parts.join("\n\n---\n\n");
        cacheExpiry = Date.now() + CACHE_TTL;
        console.log(`[Drive] Knowledge base loaded: ${files.length} files, ${cachedContent.length} chars`);
        return cachedContent;
    }
    catch (err) {
        console.error("[Drive] Failed to load knowledge base:", err?.message ?? err);
        return "";
    }
}
