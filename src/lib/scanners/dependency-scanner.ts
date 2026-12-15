import { randomUUID } from "crypto";
import { execFile } from "child_process";
import { mkdtemp, writeFile, rm } from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";
import type { SecurityFinding, Severity } from "@/lib/types";

const exec = promisify(execFile);

interface OsvVuln {
  id?: string;
  summary?: string;
  details?: string;
  database_specific?: { severity?: string };
}

interface OsvResponse {
  vulns?: OsvVuln[];
}

function mapNpmSeverity(sev?: string): Severity {
  const s = (sev ?? "").toLowerCase();
  if (s === "critical") return "critical";
  if (s === "high") return "high";
  if (s === "moderate" || s === "medium") return "medium";
  if (s === "low") return "low";
  return "medium";
}

async function queryOsv(packageName: string, version: string): Promise<SecurityFinding[]> {
  const response = await fetch("https://api.osv.dev/v1/query", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      package: { name: packageName, ecosystem: "npm" },
      version,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) return [];
  const data = (await response.json()) as OsvResponse;
  return (data.vulns ?? []).map((v) => ({
    id: randomUUID(),
    title: `OSV: ${v.id ?? "advisory"} in ${packageName}@${version}`,
    description: v.summary ?? v.details ?? "Known vulnerability in dependency.",
    severity: mapNpmSeverity(v.database_specific?.severity),
    surface: "dependencies",
    detector: "osv",
    category: "dependencies",
    remediation: `Upgrade ${packageName} to a patched version or apply vendor advisory.`,
  }));
}

export async function scanDependencies(
  packageJson: string,
  lockfile?: string,
): Promise<{ findings: SecurityFinding[]; notes: string[] }> {
  const findings: SecurityFinding[] = [];
  const notes: string[] = [];

  let parsed: { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
  try {
    parsed = JSON.parse(packageJson) as typeof parsed;
  } catch {
    throw new Error("package.json is not valid JSON.");
  }

  const tmp = await mkdtemp(path.join(os.tmpdir(), "bms-audit-"));
  try {
    await writeFile(path.join(tmp, "package.json"), packageJson, "utf8");
    if (lockfile) {
      await writeFile(path.join(tmp, "package-lock.json"), lockfile, "utf8");
    }

    try {
      const { stdout } = await exec(
        "npm",
        ["audit", "--json", "--package-lock-only"],
        { cwd: tmp, timeout: 60_000, shell: process.platform === "win32" },
      );
      const audit = JSON.parse(stdout) as {
        vulnerabilities?: Record<
          string,
          { severity?: string; via?: unknown[]; name?: string; fixAvailable?: boolean }
        >;
      };
      for (const [name, vuln] of Object.entries(audit.vulnerabilities ?? {})) {
        if (name === "metadata") continue;
        findings.push({
          id: randomUUID(),
          title: `npm audit: ${name}`,
          description: `Severity: ${vuln.severity ?? "unknown"}. ${
            vuln.fixAvailable ? "Fix available via npm audit fix." : "Review upgrade path."
          }`,
          severity: mapNpmSeverity(vuln.severity),
          surface: "dependencies",
          detector: "npm-audit",
          category: "dependencies",
          remediation: "Run npm audit fix or upgrade the affected package.",
        });
      }
    } catch (err: unknown) {
      const e = err as { stdout?: string; message?: string };
      if (e.stdout) {
        try {
          const audit = JSON.parse(e.stdout) as {
            vulnerabilities?: Record<string, { severity?: string; fixAvailable?: boolean }>;
          };
          for (const [name, vuln] of Object.entries(audit.vulnerabilities ?? {})) {
            findings.push({
              id: randomUUID(),
              title: `npm audit: ${name}`,
              description: `Severity: ${vuln.severity ?? "unknown"}`,
              severity: mapNpmSeverity(vuln.severity),
              surface: "dependencies",
              detector: "npm-audit",
              category: "dependencies",
              remediation: "Upgrade dependency to a non-vulnerable version.",
            });
          }
        } catch {
          notes.push("npm audit did not return parseable output; OSV fallback used.");
        }
      } else {
        notes.push("npm audit skipped (npm may need lockfile). Using OSV sample checks.");
      }
    }
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }

  const deps = { ...parsed.dependencies, ...parsed.devDependencies };
  const entries = Object.entries(deps ?? {}).slice(0, 12);
  for (const [name, range] of entries) {
    const version = range.replace(/^[^\d]*/, "").split(" ")[0] || "0.0.0";
    try {
      const osvFindings = await queryOsv(name, version);
      findings.push(...osvFindings.slice(0, 3));
    } catch {
      /* ignore single package OSV failures */
    }
  }

  return { findings, notes };
}