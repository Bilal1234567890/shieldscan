import { NextResponse } from "next/server";
import { getScanForVisitor } from "@/lib/db/store";
import { csvSurfaceValue } from "@/lib/findings";
import { requireVisitor } from "@/lib/scan-context";

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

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
          csvCell(f.title),
          f.severity,
          f.detector,
          csvCell(csvSurfaceValue(f)),
          f.category ?? "",
          csvCell(f.remediation),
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