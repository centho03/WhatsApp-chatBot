import type { Logger } from "../logger";
import type { Knowledge, KnowledgeDocument, KnowledgeSource } from "./types";

const TTL_MS = 30 * 60_000;
const RETRY_MS = 60_000;
/** Roughly 100k tokens. Beyond this, retrieval would be a better fit. */
const MAX_TEXT_CHARS = 400_000;
/** Base64 characters; keeps the request under Gemini's inline limit. */
const MAX_SCAN_CHARS = 14_000_000;

/**
 * Keeps the knowledge base in memory. Once loaded, customers never wait for a
 * refresh: they get the current copy while a new one loads in the background,
 * and a failed refresh leaves the last good copy in place.
 */
export class KnowledgeCache {
  private current: Knowledge | null = null;
  private staleAt = 0;
  private loading: Promise<Knowledge> | null = null;

  constructor(
    private readonly source: KnowledgeSource,
    private readonly log: Logger,
    private readonly now: () => number = Date.now
  ) {}

  async get(): Promise<Knowledge> {
    if (this.current && this.now() < this.staleAt) return this.current;
    const refresh = this.refresh();
    if (!this.current) return refresh;
    refresh.catch(() => {}); // already logged; the last good copy stays in use
    return this.current;
  }

  private refresh(): Promise<Knowledge> {
    this.loading ??= this.load().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async load(): Promise<Knowledge> {
    try {
      const docs = await this.source.load();
      this.current = this.combine(docs);
      this.staleAt = this.now() + TTL_MS;
      this.log.info({ documents: docs.length, characters: this.current.text.length }, "knowledge base loaded");
      return this.current;
    } catch (err) {
      this.staleAt = this.now() + RETRY_MS;
      this.log.error({ err }, "knowledge base refresh failed");
      throw err;
    }
  }

  private combine(docs: KnowledgeDocument[]): Knowledge {
    const texts: string[] = [];
    const scannedPdfs: string[] = [];
    let textSize = 0;
    let scanSize = 0;
    for (const doc of docs) {
      const scan = doc.scannedPdf;
      const fits = scan
        ? scanSize + scan.length <= MAX_SCAN_CHARS
        : textSize + doc.text.length <= MAX_TEXT_CHARS;
      if (!fits) {
        this.log.warn({ file: doc.name }, "knowledge base is full; file left out");
      } else if (scan) {
        scannedPdfs.push(scan);
        scanSize += scan.length;
      } else if (doc.text) {
        texts.push(`## ${doc.name}\n${doc.text}`);
        textSize += doc.text.length;
      }
    }
    return { text: texts.join("\n\n"), scannedPdfs };
  }
}
