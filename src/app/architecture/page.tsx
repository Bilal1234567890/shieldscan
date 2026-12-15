"use client";

import { ArchitectureScene } from "@/components/architecture-scene";

const STEPS = [
  "You submit code, uploads, URLs, or GitHub targets from the browser (no login).",
  "Next.js API routes authenticate your device via cookie and record IP/region for your history only.",
  "Static engines check secrets, injection patterns, syntax (missing tags, unclosed braces).",
  "Optional Rust worker, ZAP container, npm/OSV, and AI add depth when enabled on the server.",
  "Results return pass %, severity colors, exports; history stays isolated per browser.",
];

export default function ArchitecturePage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-12 lg:px-8">
      <header>
        <h1 className="text-3xl font-semibold text-foreground">System architecture</h1>
        <p className="mt-2 text-muted">
          Interactive 3D view of BMS Alpha Tech Hub Shield Scan — how files move through scanners and
          storage.
        </p>
      </header>

      <ArchitectureScene />

      <section className="rounded-lg border border-border bg-card p-6">
        <h2 className="text-lg font-semibold">Procedure (end to end)</h2>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-muted">
          {STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}