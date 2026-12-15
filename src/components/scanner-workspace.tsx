"use client";

import { useEffect, useRef, useState } from "react";
import type { ScanResponse } from "@/lib/types";
import { FileUploadPanel } from "./file-upload-panel";
import { FindingsPanel } from "./findings-panel";
import { ScanProgressBar } from "./scan-progress-bar";

const SAMPLE_VULN = `<div class="card">
  <p>Hello</p>
// missing closing div
const apiKey = "sk-live-demo";
`;

type Tab = "code" | "upload" | "url" | "deps" | "github";

async function readJsonResponse(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  if (!text.trim()) {
    throw new Error(
      res.ok
        ? "Server returned an empty response."
        : `Server error (${res.status}). Redeploy after setting DATABASE_URL, or check Vercel logs.`,
    );
  }
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`Invalid server response (${res.status}). Check deployment logs.`);
  }
}

const STAGE_LABELS: Record<Tab, string> = {
  code: "Syntax + static security rules",
  upload: "Reading files and running batch analysis",
  url: "Live surface + optional dynamic scan",
  deps: "npm audit and OSV CVE lookup",
  github: "Repository file scan",
};

export function ScannerWorkspace() {
  const [tab, setTab] = useState<Tab>("code");
  const [code, setCode] = useState(SAMPLE_VULN);
  const [filename, setFilename] = useState("src/app/page.tsx");
  const [url, setUrl] = useState("https://example.com");
  const [packageJson, setPackageJson] = useState('{\n  "name": "demo-app",\n  "dependencies": { "express": "4.17.0" }\n}');
  const [ghOwner, setGhOwner] = useState("");
  const [ghRepo, setGhRepo] = useState("");
  const [ghRef, setGhRef] = useState("main");
  const [useAi, setUseAi] = useState(false);
  const [probePaths, setProbePaths] = useState(true);
  const [useZap, setUseZap] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadZip, setUploadZip] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResponse | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, []);

  function startProgress(label: string) {
    setProgress(5);
    setProgressLabel(label);
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = setInterval(() => {
      setProgress((p) => (p >= 92 ? p : p + 3));
    }, 300);
  }

  function endProgress() {
    if (tickRef.current) clearInterval(tickRef.current);
    setProgress(100);
  }

  async function runScan() {
    setLoading(true);
    setError(null);
    setResult(null);
    startProgress(STAGE_LABELS[tab]);

    try {
      if (tab === "upload") {
        const form = new FormData();
        form.set("useAi", String(useAi));
        if (uploadZip) form.set("archive", uploadZip);
        uploadFiles.forEach((f) => form.append("files", f));
        const res = await fetch("/api/scan/upload", { method: "POST", body: form });
        const data = await readJsonResponse(res);
        if (!res.ok) throw new Error(String(data.error ?? "Upload scan failed."));
        endProgress();
        setResult(data as unknown as ScanResponse);
        return;
      }

      let endpoint = "/api/scan/code";
      let payload: Record<string, unknown> = {};
      if (tab === "code") payload = { code, filename, useAi };
      else if (tab === "url") {
        endpoint = "/api/scan/url";
        payload = { url, probePaths, useAi, zap: useZap };
      } else if (tab === "deps") {
        endpoint = "/api/scan/deps";
        payload = { packageJson };
      } else {
        endpoint = "/api/scan/github";
        payload = { owner: ghOwner, repo: ghRepo, ref: ghRef };
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await readJsonResponse(res);
      if (!res.ok) throw new Error(String(data.error ?? "Scan failed."));
      endProgress();
      setResult(data as unknown as ScanResponse);
    } catch (err) {
      if (tickRef.current) clearInterval(tickRef.current);
      setProgress(0);
      setError(err instanceof Error ? err.message : "Scan failed.");
    } finally {
      setLoading(false);
    }
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "code", label: "Paste code" },
    { id: "upload", label: "Upload" },
    { id: "url", label: "Live URL" },
    { id: "deps", label: "Dependencies" },
    { id: "github", label: "GitHub" },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 lg:px-8">
      <div className="mb-6 rounded-lg border border-border bg-card p-4">
        <p className="text-sm text-muted">
          No login required. Your scans are tied to this browser via a secure cookie, with IP and
          approximate location stored only for your private history view.
        </p>
      </div>

      <div className="mb-6 flex flex-wrap gap-1 border-b border-border pb-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-t-md px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.id
                ? "border border-b-0 border-emerald-600 bg-emerald-600 text-white shadow-sm"
                : "text-muted hover:bg-emerald-50 hover:text-emerald-800 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-200"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-4">
          {tab === "code" && (
            <>
              <label className="block text-sm">
                <span className="text-muted">File label</span>
                <input
                  className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                />
              </label>
              <label className="block text-sm">
                <span className="text-muted">Source</span>
                <textarea
                  className="mt-1 min-h-64 w-full rounded-md border border-border bg-background p-3 font-mono text-sm"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  spellCheck={false}
                />
              </label>
            </>
          )}

          {tab === "upload" && (
            <FileUploadPanel
              disabled={loading}
              onFilesReady={(files, zip) => {
                setUploadFiles(files);
                setUploadZip(zip);
              }}
            />
          )}

          {tab === "url" && (
            <>
              <label className="block text-sm">
                <span className="text-muted">HTTPS URL</span>
                <input
                  className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={probePaths} onChange={(e) => setProbePaths(e.target.checked)} />
                Probe common exposed paths
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={useZap} onChange={(e) => setUseZap(e.target.checked)} />
                Dynamic scan worker (admin-configured)
              </label>
            </>
          )}

          {tab === "deps" && (
            <textarea
              className="min-h-64 w-full rounded-md border border-border bg-background p-3 font-mono text-sm"
              value={packageJson}
              onChange={(e) => setPackageJson(e.target.value)}
            />
          )}

          {tab === "github" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                placeholder="Owner"
                className="rounded-md border border-border bg-background px-3 py-2 text-sm"
                value={ghOwner}
                onChange={(e) => setGhOwner(e.target.value)}
              />
              <input
                placeholder="Repository"
                className="rounded-md border border-border bg-background px-3 py-2 text-sm"
                value={ghRepo}
                onChange={(e) => setGhRepo(e.target.value)}
              />
              <input
                placeholder="Branch"
                className="rounded-md border border-border bg-background px-3 py-2 text-sm sm:col-span-2"
                value={ghRef}
                onChange={(e) => setGhRef(e.target.value)}
              />
            </div>
          )}

          {(tab === "code" || tab === "upload") && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
              Optional AI review (server configuration)
            </label>
          )}
          {tab === "url" && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
              Optional AI review
            </label>
          )}

          <button
            type="button"
            onClick={runScan}
            disabled={loading || (tab === "upload" && !uploadFiles.length && !uploadZip)}
            className="w-full rounded-md bg-emerald-600 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
          >
            {loading ? "Scan in progress…" : "Run scan"}
          </button>

          {(loading || progress > 0) && (
            <ScanProgressBar percent={progress} label={progressLabel} active={loading} />
          )}

          {error && (
            <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </p>
          )}
        </div>

        <FindingsPanel result={result} />
      </div>
    </div>
  );
}