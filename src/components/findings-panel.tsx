"use client";

import type { ScanResponse } from "@/lib/types";
import { CategoryHealthBars } from "./category-health-bars";
import { DetectorPill } from "./detector-pill";
import { SeverityBadge } from "./severity-badge";

const cardBorder: Record<string, string> = {
  critical: "border-red-500/50 bg-red-50 dark:bg-red-950/30",
  high: "border-orange-400/50 bg-orange-50 dark:bg-orange-950/20",
  medium: "border-amber-400/40 bg-amber-50 dark:bg-amber-950/20",
  low: "border-sky-400/40 bg-sky-50 dark:bg-sky-950/20",
  info: "border-border bg-card",
};

function scoreTone(score: number): string {
  if (score >= 85) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 70) return "text-sky-600 dark:text-sky-400";
  if (score >= 50) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}

export function FindingsPanel({ result }: { result: ScanResponse | null }) {
  if (!result) {
    return (
      <section className="rounded-lg border border-border bg-card p-6 text-sm text-muted">
        Results appear here with pass rate, category bars, file paths, and line numbers where
        available.
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-border bg-card p-6">
      <header className="mb-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-md border border-border bg-background p-4">
          <p className="text-xs uppercase tracking-wide text-muted">Pass rate</p>
          <p className={`text-4xl font-semibold tabular-nums ${scoreTone(result.summary.passPercent)}`}>
            {result.summary.passPercent}%
          </p>
        </div>
        <div className="rounded-md border border-border bg-background p-4">
          <p className="text-xs uppercase tracking-wide text-muted">Security score</p>
          <p className={`text-4xl font-semibold tabular-nums ${scoreTone(result.summary.score)}`}>
            {result.summary.score}
          </p>
        </div>
      </header>

      {result.session ? (
        <p className="mb-4 text-xs text-muted">
          Session: IP {result.session.ip}
          {result.session.locationLabel ? ` · ${result.session.locationLabel}` : null}
        </p>
      ) : null}

      <CategoryHealthBars categories={result.categories} />

      <div className="mt-4 flex flex-wrap gap-2">
        {result.detectorsUsed.map((d) => (
          <DetectorPill key={d} detector={d} />
        ))}
      </div>

      {result.notes?.length ? (
        <ul className="mt-3 list-disc pl-5 text-xs text-muted">
          {result.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3 flex gap-2 text-xs">
        <a href={`/api/export/${result.scanId}?format=json`} className="text-accent hover:underline">
          Export JSON
        </a>
        <a href={`/api/export/${result.scanId}?format=csv`} className="text-accent hover:underline">
          Export CSV
        </a>
      </div>

      <ul className="mt-4 max-h-[28rem] space-y-3 overflow-y-auto">
        {result.findings.length === 0 ? (
          <li className="rounded-md border border-emerald-500/30 bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            No issues detected for this scan profile.
          </li>
        ) : (
          result.findings.map((finding) => (
            <li
              key={finding.id}
              className={`rounded-md border p-4 text-sm ${cardBorder[finding.severity]}`}
            >
              <div className="mb-2 flex flex-wrap gap-2">
                <SeverityBadge severity={finding.severity} />
                <DetectorPill detector={finding.detector} />
              </div>
              <h3 className="font-medium text-foreground">{finding.title}</h3>
              {finding.filePath ? (
                <p className="mt-1 font-mono text-xs text-accent">
                  File: {finding.filePath}
                  {finding.line ? ` · line ${finding.line}` : ""}
                </p>
              ) : null}
              <p className="mt-1 text-muted">{finding.description}</p>
              {finding.snippet ? (
                <pre className="mt-2 overflow-x-auto rounded bg-background p-2 font-mono text-xs">
                  {finding.snippet}
                </pre>
              ) : null}
              <p className="mt-2 text-xs text-foreground">
                <span className="font-semibold text-accent">Remediation:</span> {finding.remediation}
              </p>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}