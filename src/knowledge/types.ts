export interface Knowledge {
  text: string;
  /** Base64 PDFs that contain only images of text. */
  scannedPdfs: string[];
}

export interface KnowledgeDocument {
  name: string;
  text: string;
  scannedPdf?: string;
}

export interface KnowledgeSource {
  load(): Promise<KnowledgeDocument[]>;
}
