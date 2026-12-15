import { randomUUID } from "crypto";
import type { DetectorId, ScanResponse, SecurityFinding } from "@/lib/types";
import { buildCategoryHealth, buildSummary } from "@/lib/summary";

export function assembleScanResponse(options: {
  target: string;
  findings: SecurityFinding[];
  detectorsUsed: DetectorId[];
  aiEnabled: boolean;
  started: number;
  notes?: string[];
  session?: { ip: string; locationLabel?: string };
}): ScanResponse {
  const { findings, target, detectorsUsed, aiEnabled, started, notes, session } = options;
  const summary = buildSummary(findings);
  return {
    scanId: randomUUID(),
    target,
    finishedAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    summary,
    categories: buildCategoryHealth(findings),
    findings,
    detectorsUsed,
    aiEnabled,
    notes,
    session,
  };
}