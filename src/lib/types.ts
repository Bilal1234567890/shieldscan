export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type Surface =
  | "code"
  | "frontend"
  | "backend"
  | "api"
  | "config"
  | "dependencies";

export type DetectorId =
  | "rules-engine"
  | "rust-engine"
  | "ai-analyzer"
  | "header-audit"
  | "path-probe"
  | "tls-check"
  | "npm-audit"
  | "osv"
  | "github"
  | "zap"
  | "syntax-check";

export interface SecurityFinding {
  id: string;
  title: string;
  description: string;
  severity: Severity;
  surface: Surface;
  detector: DetectorId;
  cwe?: string;
  owasp?: string;
  line?: number;
  snippet?: string;
  remediation: string;
  category?: string;
  /** Relative path or file label where this issue was found. */
  filePath?: string;
}

export interface CodeScanRequest {
  code: string;
  filename?: string;
  language?: string;
  useAi?: boolean;
  teamId?: string;
}

export interface UrlScanRequest {
  url: string;
  probePaths?: boolean;
  useAi?: boolean;
  zap?: boolean;
  teamId?: string;
}

export interface DependencyScanRequest {
  packageJson: string;
  lockfile?: string;
  ecosystem?: "npm";
  teamId?: string;
}

export interface GitHubScanRequest {
  owner: string;
  repo: string;
  ref?: string;
  pathsLimit?: number;
  teamId?: string;
}

export interface ScanSummary {
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
  score: number;
  passPercent: number;
  checksPassed: number;
  checksTotal: number;
}

export interface CategoryHealth {
  id: string;
  label: string;
  passPercent: number;
  failed: number;
  passed: number;
  tone: "excellent" | "good" | "warning" | "critical";
}

export interface ScanResponse {
  scanId: string;
  target: string;
  finishedAt: string;
  durationMs: number;
  summary: ScanSummary;
  categories: CategoryHealth[];
  findings: SecurityFinding[];
  detectorsUsed: DetectorId[];
  aiEnabled: boolean;
  notes?: string[];
  teamId?: string;
  session?: {
    ip: string;
    locationLabel?: string;
  };
}

export interface ScanProgressEvent {
  stage: string;
  percent: number;
  message: string;
}

export interface StoredScan extends ScanResponse {
  createdAt: string;
  kind: "code" | "url" | "deps" | "github" | "full" | "upload";
  visitorId: string;
}

export interface TeamRecord {
  id: string;
  name: string;
  createdAt: string;
}

export interface UserRecord {
  id: string;
  email: string;
  displayName: string;
  teamIds: string[];
  createdAt: string;
}