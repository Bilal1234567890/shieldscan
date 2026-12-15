import type { CategoryHealth, ScanSummary, SecurityFinding, Severity } from "@/lib/types";

const WEIGHTS: Record<Severity, number> = {
  critical: 25,
  high: 15,
  medium: 8,
  low: 3,
  info: 0,
};

const CATEGORY_LABELS: Record<string, string> = {
  secrets: "Secrets & credentials",
  injection: "Injection & XSS",
  transport: "Transport & TLS",
  headers: "Security headers",
  exposure: "Exposure & paths",
  dependencies: "Dependency CVEs",
  auth: "Auth & session",
  dast: "Dynamic (ZAP)",
  github: "Repository surface",
  general: "General hygiene",
};

function toneForPercent(passPercent: number): CategoryHealth["tone"] {
  if (passPercent >= 90) return "excellent";
  if (passPercent >= 75) return "good";
  if (passPercent >= 50) return "warning";
  return "critical";
}

function categoryForFinding(f: SecurityFinding): string {
  if (f.category) return f.category;
  if (f.detector === "npm-audit" || f.detector === "osv") return "dependencies";
  if (f.detector === "zap") return "dast";
  if (f.detector === "github") return "github";
  if (f.detector === "tls-check") return "transport";
  if (f.detector === "header-audit") return "headers";
  if (f.detector === "path-probe") return "exposure";
  if (f.title.toLowerCase().includes("secret") || f.title.toLowerCase().includes("key"))
    return "secrets";
  if (f.cwe?.includes("89") || f.cwe?.includes("79") || f.title.toLowerCase().includes("sql"))
    return "injection";
  if (f.title.toLowerCase().includes("cookie") || f.title.toLowerCase().includes("jwt"))
    return "auth";
  return "general";
}

export function buildSummary(findings: SecurityFinding[]): ScanSummary {
  const counts = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  let penalty = 0;

  for (const f of findings) {
    counts[f.severity] += 1;
    penalty += WEIGHTS[f.severity];
  }

  const score = Math.max(0, Math.min(100, 100 - penalty));
  const checksTotal = Math.max(findings.length, 1);
  const failWeight =
    counts.critical * 4 +
    counts.high * 3 +
    counts.medium * 2 +
    counts.low +
    counts.info * 0.25;
  const maxWeight = checksTotal * 4;
  const passPercent =
    findings.length === 0
      ? 100
      : Math.round(Math.max(0, 100 - (failWeight / maxWeight) * 100));

  return {
    ...counts,
    score,
    passPercent,
    checksPassed: Math.max(0, checksTotal - findings.filter((f) => f.severity !== "info").length),
    checksTotal,
  };
}

export function buildCategoryHealth(findings: SecurityFinding[]): CategoryHealth[] {
  const buckets = new Map<string, SecurityFinding[]>();

  for (const f of findings) {
    const cat = categoryForFinding(f);
    const list = buckets.get(cat) ?? [];
    list.push(f);
    buckets.set(cat, list);
  }

  const categories: CategoryHealth[] = [];

  for (const [id, items] of buckets) {
    const failScore = items.reduce((sum, f) => sum + WEIGHTS[f.severity], 0);
    const maxScore = items.length * WEIGHTS.critical;
    const passPercent =
      items.length === 0 ? 100 : Math.round(Math.max(0, 100 - (failScore / maxScore) * 100));
    const failed = items.filter((i) => i.severity !== "info").length;
    categories.push({
      id,
      label: CATEGORY_LABELS[id] ?? id,
      passPercent,
      failed,
      passed: Math.max(0, items.length - failed),
      tone: toneForPercent(passPercent),
    });
  }

  if (findings.length === 0) {
    categories.push({
      id: "general",
      label: CATEGORY_LABELS.general,
      passPercent: 100,
      failed: 0,
      passed: 1,
      tone: "excellent",
    });
  }

  categories.sort((a, b) => a.passPercent - b.passPercent);
  return categories;
}