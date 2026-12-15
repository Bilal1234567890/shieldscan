import type { DetectorId } from "@/lib/types";

const labels: Record<DetectorId, string> = {
  "rules-engine": "Rules engine",
  "rust-engine": "Rust engine",
  "ai-analyzer": "AI analyzer",
  "header-audit": "Header audit",
  "path-probe": "Path probe",
  "tls-check": "TLS check",
  "npm-audit": "npm audit",
  osv: "OSV",
  github: "GitHub",
  zap: "OWASP ZAP",
  "syntax-check": "Syntax check",
};

export function DetectorPill({ detector }: { detector: DetectorId }) {
  return (
    <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-200 ring-1 ring-emerald-500/30">
      {labels[detector]}
    </span>
  );
}