import { NextResponse } from "next/server";
import { listScans } from "@/lib/db/store";
import { requireVisitor } from "@/lib/scan-context";

export async function GET(request: Request) {
  const visitorCheck = await requireVisitor(request);
  if (visitorCheck instanceof NextResponse) return visitorCheck;

  const { searchParams } = new URL(request.url);
  const limit = Number(searchParams.get("limit") ?? "50");
  const scans = await listScans(
    visitorCheck.session.visitorId,
    Number.isFinite(limit) ? limit : 50,
  );

  return NextResponse.json({
    scans,
    session: {
      ip: visitorCheck.session.ip,
      locationLabel: visitorCheck.session.locationLabel,
    },
  });
}