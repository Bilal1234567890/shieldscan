import { NextResponse } from "next/server";
import { requireVisitor, finishScan } from "@/lib/scan-context";
import { rustScannerConfigured, scanCodeWithRust } from "@/lib/rust-client";
import { analyzeCodeWithAi, aiAnalysisAvailable } from "@/lib/scanners/ai-analyzer";
import { scanCodeWithRules } from "@/lib/scanners/code-scanner";
import { analyzeSyntax } from "@/lib/scanners/syntax-analyzer";
import { attachFilePath } from "@/lib/findings";
import type { CodeScanRequest, DetectorId } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const started = Date.now();
    const visitorCheck = await requireVisitor(request);
    if (visitorCheck instanceof NextResponse) return visitorCheck;

    let body: CodeScanRequest;
    try {
      body = (await request.json()) as CodeScanRequest;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const code = body.code?.trim();
    if (!code) {
      return NextResponse.json({ error: "Code is required." }, { status: 400 });
    }
    if (code.length > 200_000) {
      return NextResponse.json({ error: "Code exceeds 200KB limit." }, { status: 400 });
    }

    const path = body.filename ?? "snippet.txt";
    const useAi = Boolean(body.useAi) && aiAnalysisAvailable();
    const detectorsUsed: DetectorId[] = ["rules-engine", "syntax-check"];
    const findings = attachFilePath(
      [...scanCodeWithRules(code, path), ...analyzeSyntax(path, code)],
      path,
    );

    const notes: string[] = [];
    if (body.useAi && !aiAnalysisAvailable()) {
      notes.push("Set OPENAI_API_KEY in .env.local to enable AI analysis.");
    }

    if (rustScannerConfigured()) {
      detectorsUsed.push("rust-engine");
      try {
        findings.push(...attachFilePath(await scanCodeWithRust(code, path), path));
      } catch (error) {
        notes.push(error instanceof Error ? error.message : "Rust scanner unavailable.");
      }
    }

    if (useAi) {
      detectorsUsed.push("ai-analyzer");
      try {
        findings.push(...attachFilePath(await analyzeCodeWithAi(code, path), path));
      } catch (error) {
        notes.push(error instanceof Error ? error.message : "AI analysis failed.");
      }
    }

    const response = await finishScan({
      request,
      target: path,
      findings,
      detectorsUsed,
      aiEnabled: useAi,
      started,
      notes: notes.length ? notes : undefined,
      kind: "code",
    });

    return NextResponse.json(response);
  } catch (error) {
    console.error("/api/scan/code failed", error);
    return NextResponse.json(
      { error: "Scan failed on the server. Try again or check Vercel function logs." },
      { status: 500 },
    );
  }
}