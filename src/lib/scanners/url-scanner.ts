import { randomUUID } from "crypto";
import type { SecurityFinding } from "@/lib/types";

const PROBE_PATHS = [
  "/.env",
  "/.git/HEAD",
  "/api",
  "/api/v1",
  "/swagger",
  "/swagger-ui",
  "/graphql",
  "/admin",
  "/debug",
  "/actuator",
  "/server-status",
];

const SECURITY_HEADERS: {
  name: string;
  severity: SecurityFinding["severity"];
  remediation: string;
  description: string;
}[] = [
  {
    name: "strict-transport-security",
    severity: "medium",
    remediation: "Add Strict-Transport-Security with includeSubDomains and a long max-age.",
    description: "HSTS is missing; browsers may allow downgrade to HTTP.",
  },
  {
    name: "content-security-policy",
    severity: "medium",
    remediation: "Define a Content-Security-Policy that restricts script and connect sources.",
    description: "CSP is missing; XSS impact is harder to contain.",
  },
  {
    name: "x-frame-options",
    severity: "low",
    remediation: "Set X-Frame-Options: DENY or SAMEORIGIN, or use CSP frame-ancestors.",
    description: "Clickjacking protections are not advertised.",
  },
  {
    name: "x-content-type-options",
    severity: "low",
    remediation: 'Set X-Content-Type-Options: nosniff.',
    description: "MIME sniffing attacks are not mitigated at the header level.",
  },
  {
    name: "referrer-policy",
    severity: "info",
    remediation: "Set Referrer-Policy to strict-origin-when-cross-origin or stricter.",
    description: "Referrer leakage policy is not defined.",
  },
  {
    name: "permissions-policy",
    severity: "info",
    remediation: "Restrict camera, microphone, and geolocation via Permissions-Policy.",
    description: "Feature policy for powerful browser APIs is not set.",
  },
];

function normalizeHeaderMap(headers: Headers): Map<string, string> {
  const map = new Map<string, string>();
  headers.forEach((value, key) => {
    map.set(key.toLowerCase(), value);
  });
  return map;
}

function cookieIssues(setCookie: string | null): SecurityFinding[] {
  if (!setCookie) return [];
  const findings: SecurityFinding[] = [];
  const lower = setCookie.toLowerCase();
  if (!lower.includes("secure") && !lower.includes("httponly")) {
    findings.push({
      id: randomUUID(),
      title: "Session cookie missing Secure/HttpOnly flags",
      description: "Set-Cookie may be readable by scripts or sent over HTTP.",
      severity: "medium",
      surface: "frontend",
      detector: "header-audit",
      cwe: "CWE-614",
      remediation: "Set Secure and HttpOnly on sensitive cookies; use SameSite=Lax or Strict.",
    });
  } else {
    if (!lower.includes("secure")) {
      findings.push({
        id: randomUUID(),
        title: "Cookie missing Secure flag",
        description: "Cookies without Secure may be sent over cleartext HTTP.",
        severity: "medium",
        surface: "frontend",
        detector: "header-audit",
        remediation: "Add the Secure attribute to cookies.",
      });
    }
    if (!lower.includes("httponly")) {
      findings.push({
        id: randomUUID(),
        title: "Cookie missing HttpOnly flag",
        description: "JavaScript can read the cookie, increasing XSS impact.",
        severity: "medium",
        surface: "frontend",
        detector: "header-audit",
        remediation: "Add HttpOnly to session cookies.",
      });
    }
  }
  return findings;
}

export async function scanUrlSurface(
  url: string,
  options: { probePaths: boolean },
): Promise<{ findings: SecurityFinding[]; notes: string[] }> {
  const findings: SecurityFinding[] = [];
  const notes: string[] = [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "ShieldScan/0.1 (+security-audit)" },
    });

    const headerMap = normalizeHeaderMap(response.headers);
    const finalUrl = response.url;

    if (finalUrl.startsWith("http://")) {
      findings.push({
        id: randomUUID(),
        title: "Site served over HTTP",
        description: "Traffic is not encrypted in transit.",
        severity: "high",
        surface: "frontend",
        detector: "tls-check",
        cwe: "CWE-319",
        remediation: "Redirect HTTP to HTTPS and enable HSTS.",
      });
    }

    for (const required of SECURITY_HEADERS) {
      if (!headerMap.has(required.name)) {
        findings.push({
          id: randomUUID(),
          title: `Missing ${required.name} header`,
          description: required.description,
          severity: required.severity,
          surface: required.name.includes("content-security") ? "frontend" : "config",
          detector: "header-audit",
          remediation: required.remediation,
        });
      }
    }

    const server = headerMap.get("server");
    if (server) {
      findings.push({
        id: randomUUID(),
        title: "Server version disclosed",
        description: `Server header reveals: ${server}`,
        severity: "info",
        surface: "backend",
        detector: "header-audit",
        remediation: "Remove or genericize the Server header in production.",
      });
    }

    const poweredBy = headerMap.get("x-powered-by");
    if (poweredBy) {
      findings.push({
        id: randomUUID(),
        title: "Technology stack disclosed",
        description: `X-Powered-By: ${poweredBy}`,
        severity: "low",
        surface: "backend",
        detector: "header-audit",
        remediation: "Disable X-Powered-By in your framework config.",
      });
    }

    const cors = headerMap.get("access-control-allow-origin");
    if (cors === "*") {
      findings.push({
        id: randomUUID(),
        title: "Wildcard CORS on live endpoint",
        description: "Access-Control-Allow-Origin: * allows any origin to read responses.",
        severity: "medium",
        surface: "api",
        detector: "header-audit",
        cwe: "CWE-942",
        remediation: "Restrict CORS to known front-end origins.",
      });
    }

    findings.push(...cookieIssues(headerMap.get("set-cookie") ?? null));

    if (options.probePaths) {
      const origin = new URL(finalUrl).origin;
      notes.push("Path probes use safe GET requests only; confirm findings manually.");

      await Promise.all(
        PROBE_PATHS.map(async (path) => {
          try {
            const probe = await fetch(`${origin}${path}`, {
              method: "GET",
              redirect: "manual",
              signal: AbortSignal.timeout(5000),
              headers: { "User-Agent": "ShieldScan/0.1 (+security-audit)" },
            });
            if (probe.status === 200) {
              const text = (await probe.text()).slice(0, 120);
              const looksSensitive =
                path.includes(".env") ||
                path.includes(".git") ||
                text.includes("API_KEY") ||
                text.includes("SECRET");

              findings.push({
                id: randomUUID(),
                title: `Exposed path responds OK: ${path}`,
                description: `GET ${path} returned HTTP ${probe.status}.`,
                severity: looksSensitive ? "critical" : "high",
                surface: path.startsWith("/api") ? "api" : "backend",
                detector: "path-probe",
                remediation:
                  "Block public access, return 404, or require authentication for sensitive routes.",
                snippet: text || undefined,
              });
            }
          } catch {
            /* ignore probe errors */
          }
        }),
      );
    }
  } finally {
    clearTimeout(timeout);
  }

  return { findings, notes };
}