import { readdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { MIME, parseDocument } from "./parse";
import type { KnowledgeDocument, KnowledgeSource } from "./types";

const BY_EXTENSION: Record<string, string> = {
  ".pdf": MIME.pdf,
  ".docx": MIME.docx,
  ".xlsx": MIME.xlsx,
  ".txt": MIME.text,
  ".md": MIME.markdown,
  ".csv": MIME.csv,
};

/** Reads documents from a local folder. Used when Google Drive is not configured. */
export class FolderSource implements KnowledgeSource {
  constructor(private readonly path: string) {}

  async load(): Promise<KnowledgeDocument[]> {
    const names = (await readdir(this.path)).filter((n) => BY_EXTENSION[extname(n).toLowerCase()]).sort();
    return Promise.all(
      names.map(async (name) =>
        parseDocument(name, BY_EXTENSION[extname(name).toLowerCase()]!, await readFile(join(this.path, name)))
      )
    );
  }
}
