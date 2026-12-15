import { NextResponse } from "next/server";
import { getScanForVisitor } from "@/lib/db/store";
import { requireVisitor } from "@/lib/scan-context";

export async function GET(
  request: Request,
  context: { params: Promise<{ scanId: string }> },
) {
  const visitorCheck = await requireVisitor(request);
  if (visitorCheck instanceof NextResponse) return visitorCheck;

  const { scanId } = await context.params;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") ?? "json";

  const scan = await getScanForVisitor(scanId, visitorCheck.session.visitorId);
  if (!scan) {
    return NextResponse.json({ error: "Scan not found." }, { status: 404 });
  }

  if (format === "csv") {
    const header =
      "id,title,severity,detector,surface,category,remediation\n";
    const rows = scan.findings
      .map((f) =>
        [
          f.id,
          `"${f.title.replace(/"/g, '""')}"`,
          f.severity,
          f.detector,
          f.surface,
          f.category ?? "",
          `"${f.remediation.replace(/"/g, '""')}"`,
        ].join(","),
      )
      .join("\n");
    return new NextResponse(header + rows, {
      headers: {
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="bms-shield-scan-${scanId}.csv"`,
      },
    });
  }

  return NextResponse.json(scan, {
    headers: {
      "Content-Disposition": `attachment; filename="bms-shield-scan-${scanId}.json"`,
    },
  });
}