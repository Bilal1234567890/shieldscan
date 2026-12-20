export interface ExplainedLine {
  line: number;
  code: string;
  explanation: string;
  example?: string;
  analogy?: string;
  webUse?: string;
  purpose?: string;
  whyExample?: string;
}

export interface ExplainResult {
  explainId: string;
  filePath: string;
  sourceKind: "paste" | "file" | "folder" | "zip";
  overview: string;
  languageHint: string;
  lines: ExplainedLine[];
  truncated: boolean;
  engine: "ai" | "local";
  createdAt: string;
}

export interface StoredExplanation extends ExplainResult {
  visitorId: string;
}
