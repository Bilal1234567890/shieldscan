import type { ExplainResult } from "@/lib/explain/types";

function safeFileName(filePath: string): string {
  const base = filePath.replace(/\\/g, "/").split("/").pop() || "explained-code";
  return base.replace(/[^\w.\-]+/g, "_");
}

export function buildExplanationDocument(result: ExplainResult): string {
  const code = result.lines.map((line) => line.code).join("\n");
  const parts = [
    "BMS Alpha Tech Hub — Code Explanation",
    `File: ${result.filePath}`,
    `Language: ${result.languageHint}`,
    `Explained at: ${result.createdAt}`,
    `Source: ${result.sourceKind}`,
    "",
    "Overview",
    result.overview,
    "",
    "Original code",
    "----------------------------------------",
    code,
    "----------------------------------------",
    "",
    "Line-by-line explanation",
    "",
  ];

  for (const line of result.lines) {
    parts.push(`Line ${line.line}`);
    parts.push(line.code || "(blank line)");
    parts.push(`What this line does: ${line.explanation}`);
    if (line.example) parts.push(`Student example:\n${line.example}`);
    if (line.analogy) parts.push(`Real-world comparison: ${line.analogy}`);
    if (line.webUse) parts.push(`How it is used on the web: ${line.webUse}`);
    if (line.purpose) parts.push(`Purpose: ${line.purpose}`);
    if (line.whyExample) parts.push(`Why this example helps: ${line.whyExample}`);
    parts.push("");
  }

  return parts.join("\n");
}

export function downloadExplanation(result: ExplainResult): void {
  const text = buildExplanationDocument(result);
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${safeFileName(result.filePath)}-explanation.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
