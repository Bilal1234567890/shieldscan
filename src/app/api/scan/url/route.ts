import { NextResponse } from "next/server";
import { requireVisitor, finishScan } from "@/lib/scan-context";
import { analyzeUrlWithAi, aiAnalysisAvailable } from "@/lib/scanners/ai-analyzer";
import { scanUrlSurface } from "@/lib/scanners/url-scanner";
import { runZapSpiderScan } from "@/lib/scanners/zap-scanner";
import type { DetectorId, SecurityFinding, UrlScanRequest } from "@/lib/types";
import { assertPublicHttpUrl } from "@/lib/url-guard";

export async function POST(request: Request) {
  const started = Date.now();
  const visitorCheck = await requireVisitor(request);
  if (visitorCheck instanceof NextResponse) return visitorCheck;

  let body: UrlScanRequest;
  try {
    body = (await request.json()) as UrlScanRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.url?.trim()) {
    return NextResponse.json({ error: "URL is required." }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = assertPublicHttpUrl(body.url);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid URL." },
      { status: 400 },
    );
  }

  const probePaths = body.probePaths !== false;
  const useAi = Boolean(body.useAi) && aiAnalysisAvailable();
  const wantZap = body.zap !== false;
  const detectorsUsed: DetectorId[] = ["header-audit", "tls-check"];
  if (probePaths) detectorsUsed.push("path-probe");

  const notes: string[] = [];
  if (body.useAi && !aiAnalysisAvailable()) {
    notes.push("Set OPENAI_API_KEY in .env.local to enable AI analysis.");
  }

  let findings: SecurityFinding[];
  try {
    const result = await scanUrlSurface(parsed.toString(), { probePaths });
    findings = result.findings;
    notes.push(...result.notes);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Could not reach the target URL.",
      },
      { status: 502 },
    );
  }

  if (wantZap) {
    detectorsUsed.push("zap");
    try {
      const zap = await runZapSpiderScan(parsed.toString());
      findings = [...findings, ...zap.findings];
      notes.push(...zap.notes);
    } catch (error) {
      notes.push(error instanceof Error ? error.message : "ZAP scan failed.");
    }
  }

  if (useAi) {
    detectorsUsed.push("ai-analyzer");
    const headerLines = findings
      .filter((f) => f.detector === "header-audit")
      .map((f) => `- ${f.title}`)
      .join("\n");
    const probeLines = findings
      .filter((f) => f.detector === "path-probe" || f.detector === "zap")
      .map((f) => `- ${f.title}`)
      .join("\n");
    try {
      findings = [
        ...findings,
        ...(await analyzeUrlWithAi(
          parsed.toString(),
          headerLines || "No header issues recorded.",
          probeLines || "No dynamic issues recorded.",
        )),
      ];
    } catch (error) {
      notes.push(
        error instanceof Error ? error.message : "AI analysis failed unexpectedly.",
      );
    }
  }

  const response = await finishScan({
    request,
    target: parsed.toString(),
    findings,
    detectorsUsed,
    aiEnabled: useAi,
    started,
    notes: notes.length ? notes : undefined,
    kind: "url",
  });

  return NextResponse.json(response);
}