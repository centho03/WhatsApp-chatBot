import { auth, drive as createDrive, type drive_v3 } from "@googleapis/drive";
import type { Logger } from "../logger";
import { isSupported, MIME, parseDocument } from "./parse";
import type { KnowledgeDocument, KnowledgeSource } from "./types";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Google's own formats have no bytes to download and must be exported. */
const EXPORT_AS: Record<string, string> = {
  "application/vnd.google-apps.document": MIME.text,
  "application/vnd.google-apps.spreadsheet": MIME.xlsx,
};

export function createDriveClient(serviceAccountJson: string): drive_v3.Drive {
  return createDrive({
    version: "v3",
    auth: new auth.GoogleAuth({
      credentials: JSON.parse(serviceAccountJson),
      scopes: ["https://www.googleapis.com/auth/drive.readonly"],
    }),
  });
}

/** Reads a shared Drive folder, downloading only files that changed. */
export class DriveSource implements KnowledgeSource {
  private parsed = new Map<string, { version: string; doc: KnowledgeDocument }>();

  constructor(
    private readonly drive: drive_v3.Drive,
    private readonly folderId: string,
    private readonly log: Logger
  ) {}

  async load(): Promise<KnowledgeDocument[]> {
    const next: typeof this.parsed = new Map();
    for (const file of await this.listFiles()) {
      const { id, name, mimeType } = file;
      if (!id || !name || !mimeType) continue;
      const exportType = EXPORT_AS[mimeType];
      const type = exportType ?? mimeType;
      if (!isSupported(type) || Number(file.size ?? 0) > MAX_FILE_BYTES) {
        this.log.warn({ file: name, mimeType }, "skipping unsupported or oversized file");
        continue;
      }

      const previous = this.parsed.get(id);
      const version = file.modifiedTime ?? "";
      if (previous && previous.version === version) {
        next.set(id, previous);
        continue;
      }
      try {
        const data = await this.download(id, exportType);
        next.set(id, { version, doc: await parseDocument(name, type, data) });
      } catch (err) {
        this.log.error({ err, file: name }, "could not read file");
        // An outdated copy beats losing the document entirely.
        if (previous) next.set(id, previous);
      }
    }
    this.parsed = next;
    return [...next.values()].map((entry) => entry.doc);
  }

  private async listFiles(): Promise<drive_v3.Schema$File[]> {
    const files: drive_v3.Schema$File[] = [];
    let pageToken: string | undefined;
    do {
      const { data } = await this.drive.files.list({
        q: `'${this.folderId}' in parents and trashed = false`,
        fields: "nextPageToken, files(id, name, mimeType, modifiedTime, size)",
        orderBy: "name",
        pageSize: 100,
        pageToken,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
      });
      files.push(...(data.files ?? []));
      pageToken = data.nextPageToken ?? undefined;
    } while (pageToken);
    return files;
  }

  private async download(fileId: string, exportType?: string): Promise<Buffer> {
    const options = { responseType: "arraybuffer" as const };
    const { data } = exportType
      ? await this.drive.files.export({ fileId, mimeType: exportType }, options)
      : await this.drive.files.get({ fileId, alt: "media" }, options);
    return Buffer.from(data as unknown as ArrayBuffer);
  }
}
