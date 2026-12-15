const COOKIE = "bms_vid";

export function getVisitorIdFromRequest(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  const match = header.match(new RegExp(`${COOKIE}=([^;]+)`));
  return match?.[1] ?? null;
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip") ?? request.headers.get("cf-connecting-ip") ?? "unknown";
}

export async function resolveLocationLabel(ip: string): Promise<string | undefined> {
  if (ip === "unknown" || ip === "::1" || ip.startsWith("127.")) {
    return "Local / private network";
  }
  try {
    const res = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,city`,
      { signal: AbortSignal.timeout(4000), cache: "no-store" },
    );
    const data = (await res.json()) as { status?: string; city?: string; country?: string };
    if (data.status === "success") {
      return [data.city, data.country].filter(Boolean).join(", ");
    }
  } catch {
    /* optional geo */
  }
  return undefined;
}

export interface VisitorSession {
  visitorId: string;
  ip: string;
  locationLabel?: string;
}

export async function getVisitorSession(request: Request): Promise<VisitorSession | null> {
  const visitorId = getVisitorIdFromRequest(request);
  if (!visitorId) return null;
  const ip = getClientIp(request);
  const locationLabel = await resolveLocationLabel(ip);
  return { visitorId, ip, locationLabel };
}