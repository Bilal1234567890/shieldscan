import { NextResponse } from "next/server";
import { requireVisitor, finishScan } from "@/lib/scan-context";
import { scanCodeWithRust, rustScannerConfigured } from "@/lib/rust-client";
import { analyzeCodeWithAi, aiAnalysisAvailable } from "@/lib/scanners/ai-analyzer";
import { scanCodeWithRules } from "@/lib/scanners/code-scanner";
import { analyzeSyntaxBatch } from "@/lib/scanners/syntax-analyzer";
import { extractZipToFiles, filterFormFiles, isScannablePath } from "@/lib/upload/extract-files";
import { attachFilePath } from "@/lib/findings";
import type { DetectorId } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const started = Date.now();
    const visitorCheck = await requireVisitor(request);
    if (visitorCheck instanceof NextResponse) return visitorCheck;

  const contentType = request.headers.get("content-type") ?? "";
  const collected: { path: string; content: string }[] = [];
  let useAi = false;

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    useAi = form.get("useAi") === "true";
    const zip = form.get("archive");
    if (zip instanceof File && zip.size > 0) {
      if (zip.size > 15 * 1024 * 1024) {
        return NextResponse.json({ error: "Zip file must be under 15MB." }, { status: 400 });
      }
      const buffer = await zip.arrayBuffer();
      collected.push(...(await extractZipToFiles(buffer)));
    }
    for (const entry of form.getAll("files")) {
      if (!(entry instanceof File)) continue;
      const path = (form.get(`path:${entry.name}`) as string) || entry.name;
      if (!isScannablePath(path)) continue;
      const content = await entry.text();
      if (content.length <= 120_000) collected.push({ path, content });
    }
  } else {
    let body: { files?: { path: string; content: string }[]; useAi?: boolean };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return NextResponse.json({ error: "Invalid body." }, { status: 400 });
    }
    useAi = Boolean(body.useAi);
    collected.push(...filterFormFiles(body.files ?? []));
  }

  if (collected.length === 0) {
    return NextResponse.json(
      { error: "No scannable files found. Upload code files, a folder, or a .zip archive." },
      { status: 400 },
    );
  }

  const detectorsUsed: DetectorId[] = ["rules-engine", "syntax-check"];
  const notes: string[] = [`Analyzed ${collected.length} file(s).`];
  const findings: import("@/lib/types").SecurityFinding[] = [];

  for (const file of collected) {
    const rules = attachFilePath(scanCodeWithRules(file.content, file.path), file.path).map(
      (f) => ({
        ...f,
        title: `[${file.path}] ${f.title}`,
      }),
    );
    findings.push(...rules);
  }

  findings.push(...analyzeSyntaxBatch(collected));

  if (rustScannerConfigured()) {
    detectorsUsed.push("rust-engine");
    for (const file of collected.slice(0, 15)) {
      try {
        const rust = attachFilePath(await scanCodeWithRust(file.content, file.path), file.path);
        findings.push(
          ...rust.map((f) => ({ ...f, title: `[${file.path}] ${f.title}` })),
        );
      } catch {
        break;
      }
    }
  }

  const aiOn = useAi && aiAnalysisAvailable();
  if (useAi && !aiAnalysisAvailable()) {
    notes.push("Set OPENAI_API_KEY for AI analysis on uploads.");
  }
  if (aiOn) {
    detectorsUsed.push("ai-analyzer");
    const bundle = collected
      .slice(0, 5)
      .map((f) => `### ${f.path}\n${f.content.slice(0, 4000)}`)
      .join("\n\n");
    try {
      findings.push(...(await analyzeCodeWithAi(bundle, "upload-bundle")));
    } catch (error) {
      notes.push(error instanceof Error ? error.message : "AI analysis failed.");
    }
  }

  const response = await finishScan({
    request,
    target: `upload:${collected.length} files`,
    findings,
    detectorsUsed,
    aiEnabled: aiOn,
    started,
    notes,
    kind: "upload",
  });

    return NextResponse.json(response);
  } catch (error) {
    console.error("/api/scan/upload failed", error);
    return NextResponse.json(
      { error: "Upload scan failed on the server. Check Vercel logs or DATABASE_URL." },
      { status: 500 },
    );
  }
}