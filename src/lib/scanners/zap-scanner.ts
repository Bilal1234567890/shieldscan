import { randomUUID } from "crypto";
import type { SecurityFinding, Severity } from "@/lib/types";

const ZAP_BASE = process.env.ZAP_BASE_URL?.replace(/\/$/, "");
const ZAP_API_KEY = process.env.ZAP_API_KEY ?? "";

export function zapConfigured(): boolean {
  return Boolean(ZAP_BASE);
}

function mapZapRisk(risk: string): Severity {
  switch (risk) {
    case "3":
    case "High":
      return "high";
    case "2":
    case "Medium":
      return "medium";
    case "1":
    case "Low":
      return "low";
    default:
      return "info";
  }
}

async function zapGet(path: string, params: Record<string, string> = {}): Promise<unknown> {
  const url = new URL(`${ZAP_BASE}${path}`);
  if (ZAP_API_KEY) params.apikey = ZAP_API_KEY;
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), { signal: AbortSignal.timeout(120_000) });
  if (!res.ok) throw new Error(`ZAP API ${path} failed (${res.status})`);
  return res.json();
}

export async function runZapSpiderScan(
  targetUrl: string,
): Promise<{ findings: SecurityFinding[]; notes: string[] }> {
  if (!ZAP_BASE) {
    return {
      findings: [],
      notes: ["Set ZAP_BASE_URL (and optional ZAP_API_KEY) to enable OWASP ZAP worker scans."],
    };
  }

  const notes: string[] = [
    "ZAP spider + passive scan started. For authenticated apps, configure ZAP context & scripts separately.",
  ];

  const access = (await zapGet("/JSON/core/action/accessUrl/", { url: targetUrl })) as {
    accessUrl?: string;
  };
  if (!access.accessUrl) notes.push("ZAP could not access URL; check target reachability from ZAP container.");

  const spider = (await zapGet("/JSON/spider/action/scan/", {
    url: targetUrl,
    maxChildren: "10",
    recurse: "true",
  })) as { scan?: string };

  const scanId = spider.scan;
  if (scanId) {
    for (let i = 0; i < 30; i++) {
      const status = (await zapGet("/JSON/spider/view/status/", { scanId })) as { status?: string };
      if (status.status === "100") break;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  await zapGet("/JSON/pscan/action/scan/", { url: targetUrl }).catch(() => null);
  await new Promise((r) => setTimeout(r, 3000));

  const alerts = (await zapGet("/JSON/core/view/alerts/", { baseurl: targetUrl })) as {
    alerts?: {
      alert?: string;
      name?: string;
      riskdesc?: string;
      desc?: string;
      solution?: string;
      url?: string;
    }[];
  };

  const findings: SecurityFinding[] = (alerts.alerts ?? []).map((a) => ({
    id: randomUUID(),
    title: `ZAP: ${a.name ?? a.alert ?? "Alert"}`,
    description: a.desc ?? a.riskdesc ?? "Dynamic finding from OWASP ZAP.",
    severity: mapZapRisk(a.riskdesc?.split(" ")?.[0] ?? "info"),
    surface: "frontend",
    detector: "zap",
    category: "dast",
    snippet: a.url,
    remediation: a.solution ?? "Review ZAP alert and remediate server or client configuration.",
  }));

  return { findings, notes };
}