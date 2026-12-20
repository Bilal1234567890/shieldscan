import type { SecurityFinding } from "@/lib/types";

export function attachFilePath(
  findings: SecurityFinding[],
  filePath: string | undefined,
): SecurityFinding[] {
  const path = filePath?.trim();
  if (!path) return findings;
  return findings.map((finding) => ({
    ...finding,
    filePath: finding.filePath?.trim() || path,
  }));
}

function inferFilePath(finding: SecurityFinding): string | undefined {
  const titled = finding.title.match(/^\[([^\]]+)\]/);
  if (titled?.[1]) return titled[1];
  const described = finding.description.match(/\bin ([^\s]+?\.[A-Za-z0-9]+)\b/);
  if (described?.[1]) return described[1];
  return undefined;
}

export function csvSurfaceValue(finding: SecurityFinding): string {
  return finding.filePath?.trim() || inferFilePath(finding) || finding.surface;
}
