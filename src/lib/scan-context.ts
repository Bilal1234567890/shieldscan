import { NextResponse } from "next/server";
import { assembleScanResponse } from "@/lib/scan-response";
import { persistScan } from "@/lib/db/store";
import type { DetectorId, ScanResponse, SecurityFinding, StoredScan } from "@/lib/types";
import { getVisitorSession } from "@/lib/visitor";

export async function requireVisitor(
  request: Request,
): Promise<{ session: NonNullable<Awaited<ReturnType<typeof getVisitorSession>>> } | NextResponse> {
  const session = await getVisitorSession(request);
  if (!session) {
    return NextResponse.json(
      { error: "Session cookie missing. Enable cookies and refresh the page." },
      { status: 401 },
    );
  }
  return { session };
}

export async function finishScan(options: {
  request: Request;
  target: string;
  findings: SecurityFinding[];
  detectorsUsed: DetectorId[];
  aiEnabled: boolean;
  started: number;
  notes?: string[];
  kind: StoredScan["kind"];
}): Promise<ScanResponse> {
  const session = await getVisitorSession(options.request);
  const response = assembleScanResponse({
    target: options.target,
    findings: options.findings,
    detectorsUsed: options.detectorsUsed,
    aiEnabled: options.aiEnabled,
    started: options.started,
    notes: options.notes,
    session: session
      ? { ip: session.ip, locationLabel: session.locationLabel }
      : undefined,
  });

  if (session) {
    try {
      await persistScan(response, options.kind, session.visitorId);
    } catch (error) {
      console.error("persistScan failed", error);
      response.notes = [
        ...(response.notes ?? []),
        "Scan completed but history could not be saved. Check DATABASE_URL on Vercel.",
      ];
    }
  }
  return response;
}