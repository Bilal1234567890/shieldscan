import { NextResponse } from "next/server";
import { requireVisitor, finishScan } from "@/lib/scan-context";
import { scanDependencies } from "@/lib/scanners/dependency-scanner";
import type { DependencyScanRequest, DetectorId } from "@/lib/types";

export async function POST(request: Request) {
  const started = Date.now();
  const visitorCheck = await requireVisitor(request);
  if (visitorCheck instanceof NextResponse) return visitorCheck;

  let body: DependencyScanRequest;
  try {
    body = (await request.json()) as DependencyScanRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.packageJson?.trim()) {
    return NextResponse.json({ error: "packageJson is required." }, { status: 400 });
  }

  const detectorsUsed: DetectorId[] = ["npm-audit", "osv"];
  const { findings, notes } = await scanDependencies(body.packageJson, body.lockfile);

  const response = await finishScan({
    request,
    target: "package.json",
    findings,
    detectorsUsed,
    aiEnabled: false,
    started,
    notes,
    kind: "deps",
  });

  return NextResponse.json(response);
}