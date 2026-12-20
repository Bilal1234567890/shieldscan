import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { explainCodeWithAi } from "@/lib/explain/ai-explain";
import { persistExplanation } from "@/lib/explain/store";
import type { ExplainResult } from "@/lib/explain/types";
import { requireVisitor } from "@/lib/scan-context";

export async function POST(request: Request) {
  try {
    const visitorCheck = await requireVisitor(request);
    if (visitorCheck instanceof NextResponse) return visitorCheck;

    let body: {
      code?: string;
      filePath?: string;
      sourceKind?: ExplainResult["sourceKind"];
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const code = body.code ?? "";
    if (!code.trim()) {
      return NextResponse.json({ error: "Add or upload code before explaining it." }, { status: 400 });
    }
    if (code.length > 80_000) {
      return NextResponse.json({ error: "Code exceeds 80KB limit for explanation." }, { status: 400 });
    }

    const filePath = body.filePath?.trim() || "untitled.txt";
    const sourceKind = body.sourceKind ?? "paste";
    const explained = await explainCodeWithAi(code, filePath);

    const result: ExplainResult = {
      explainId: randomUUID(),
      filePath,
      sourceKind,
      overview: explained.overview,
      languageHint: explained.languageHint,
      lines: explained.lines,
      truncated: explained.truncated,
      engine: explained.engine,
      createdAt: new Date().toISOString(),
    };

    try {
      await persistExplanation(result, visitorCheck.session.visitorId);
    } catch (error) {
      console.error("persistExplanation failed", error);
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("/api/explain failed", error);
    return NextResponse.json(
      { error: "Could not explain this code. Try again." },
      { status: 500 },
    );
  }
}
