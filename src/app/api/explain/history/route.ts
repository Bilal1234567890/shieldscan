import { NextResponse } from "next/server";
import { listExplanations } from "@/lib/explain/store";
import { requireVisitor } from "@/lib/scan-context";

export async function GET(request: Request) {
  const visitorCheck = await requireVisitor(request);
  if (visitorCheck instanceof NextResponse) return visitorCheck;

  const explanations = await listExplanations(visitorCheck.session.visitorId);
  return NextResponse.json({ explanations });
}
