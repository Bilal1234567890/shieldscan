import type { SecurityFinding } from "@/lib/types";
import { randomUUID } from "crypto";

interface CodeRule {
  id: string;
  title: string;
  pattern: RegExp;
  severity: SecurityFinding["severity"];
  surface: SecurityFinding["surface"];
  cwe?: string;
  owasp?: string;
  remediation: string;
  message: string;
}

const RULES: CodeRule[] = [
  {
    id: "aws-key",
    title: "Possible AWS access key",
    pattern: /AKIA[0-9A-Z]{16}/g,
    severity: "critical",
    surface: "code",
    cwe: "CWE-798",
    owasp: "A07:2021",
    remediation: "Rotate the key immediately and load credentials from a secret manager or environment variables.",
    message: "Hard-coded AWS access key identifier detected.",
  },
  {
    id: "private-key",
    title: "Private key material in source",
    pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
    severity: "critical",
    surface: "code",
    cwe: "CWE-321",
    remediation: "Remove the key from the repo; store it in a vault and reference it at runtime.",
    message: "PEM private key block found in code.",
  },
  {
    id: "generic-secret",
    title: "Hard-coded secret or API token",
    pattern:
      /(?:api[_-]?key|secret|password|passwd|token|auth)\s*[:=]\s*['"][^'"\s]{8,}['"]/gi,
    severity: "high",
    surface: "code",
    cwe: "CWE-798",
    owasp: "A07:2021",
    remediation: "Use environment variables or a secrets manager; never commit real credentials.",
    message: "Variable assignment looks like a hard-coded credential.",
  },
  {
    id: "sql-concat",
    title: "SQL built via string concatenation",
    pattern:
      /(?:query|sql|execute)\s*\(\s*[`'"].*?\$\{|\+ \s*(?:req\.|params\.|body\.|user)/gi,
    severity: "high",
    surface: "backend",
    cwe: "CWE-89",
    owasp: "A03:2021",
    remediation: "Use parameterized queries / prepared statements instead of concatenating user input.",
    message: "Dynamic SQL construction may allow injection.",
  },
  {
    id: "eval",
    title: "Use of eval()",
    pattern: /\beval\s*\(/g,
    severity: "high",
    surface: "frontend",
    cwe: "CWE-95",
    remediation: "Avoid eval; parse JSON with JSON.parse and use safe templating.",
    message: "eval() executes arbitrary code and is a common XSS/RCE vector.",
  },
  {
    id: "inner-html",
    title: "Unsafe HTML injection",
    pattern: /(?:innerHTML|dangerouslySetInnerHTML|document\.write)\s*[=(]/g,
    severity: "medium",
    surface: "frontend",
    cwe: "CWE-79",
    owasp: "A03:2021",
    remediation: "Sanitize untrusted HTML (DOMPurify) or render via framework escaping.",
    message: "Direct HTML injection can lead to cross-site scripting (XSS).",
  },
  {
    id: "weak-hash",
    title: "Weak password hashing",
    pattern: /\b(?:md5|sha1)\s*\(\s*(?:password|passwd|pwd)/gi,
    severity: "high",
    surface: "backend",
    cwe: "CWE-328",
    remediation: "Use bcrypt, scrypt, or Argon2 with a per-user salt.",
    message: "MD5/SHA1 are unsuitable for password storage.",
  },
  {
    id: "cors-wildcard",
    title: "Overly permissive CORS",
    pattern: /Access-Control-Allow-Origin['"]?\s*[:=]\s*['"]\*['"]/gi,
    severity: "medium",
    surface: "api",
    cwe: "CWE-942",
    remediation: "Allow only trusted origins instead of * when credentials are used.",
    message: "Wildcard CORS may expose APIs to untrusted sites.",
  },
  {
    id: "tls-disable",
    title: "TLS verification disabled",
    pattern: /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0/gi,
    severity: "high",
    surface: "backend",
    cwe: "CWE-295",
    remediation: "Enable certificate verification in production; fix CA chain issues properly.",
    message: "Disabling TLS verification enables person-in-the-middle attacks.",
  },
  {
    id: "jwt-none",
    title: "JWT algorithm none or weak verification",
    pattern: /alg\s*[:=]\s*['"]none['"]|jwt\.decode\s*\(/gi,
    severity: "high",
    surface: "api",
    cwe: "CWE-347",
    remediation: "Verify JWT signatures with a strong algorithm (e.g. RS256, ES256) server-side.",
    message: "JWT handling may accept forged tokens.",
  },
];

function lineNumberForIndex(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

function snippetAroundLine(source: string, line: number): string {
  const lines = source.split("\n");
  const idx = Math.max(0, line - 1);
  return (lines[idx] ?? "").trim().slice(0, 200);
}

export function scanCodeWithRules(code: string, filePath?: string): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const seen = new Set<string>();

  for (const rule of RULES) {
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = rule.pattern.exec(code)) !== null) {
      const line = lineNumberForIndex(code, match.index);
      const dedupe = `${rule.id}:${line}:${match[0].slice(0, 40)}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);

      findings.push({
        id: randomUUID(),
        title: rule.title,
        description: rule.message,
        severity: rule.severity,
        surface: rule.surface,
        detector: "rules-engine",
        cwe: rule.cwe,
        owasp: rule.owasp,
        line,
        snippet: snippetAroundLine(code, line),
        remediation: rule.remediation,
        filePath: filePath?.trim() || undefined,
      });
    }
  }

  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  findings.sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity],
  );
  return findings;
}