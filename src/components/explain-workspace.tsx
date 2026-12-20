"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import {
  filterFileList,
  isScannableClientPath,
  MAX_FOLDER_FILES,
  pickFolderWithApi,
} from "@/lib/upload/client-folder";
import { downloadExplanation } from "@/lib/explain/download";
import type { ExplainResult, StoredExplanation } from "@/lib/explain/types";

interface LoadedFile {
  path: string;
  content: string;
}

type SourceKind = ExplainResult["sourceKind"];

async function readFiles(files: File[]): Promise<LoadedFile[]> {
  const loaded: LoadedFile[] = [];
  for (const file of files.slice(0, MAX_FOLDER_FILES)) {
    const path = (file.webkitRelativePath || file.name).replace(/\\/g, "/");
    if (!isScannableClientPath(path) && !isScannableClientPath(file.name)) continue;
    if (file.size > 120_000) continue;
    loaded.push({ path, content: await file.text() });
  }
  return loaded;
}

async function readZip(file: File): Promise<LoadedFile[]> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const loaded: LoadedFile[] = [];
  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir || !isScannableClientPath(path)) continue;
    const content = await entry.async("string");
    if (content.length > 120_000) continue;
    loaded.push({ path, content });
    if (loaded.length >= MAX_FOLDER_FILES) break;
  }
  return loaded;
}

export function ExplainWorkspace() {
  const [files, setFiles] = useState<LoadedFile[]>([]);
  const [activePath, setActivePath] = useState<string>("pasted-code.txt");
  const [code, setCode] = useState(`function greet(name) {
  const message = "Hello, " + name;
  return message;
}
`);
  const [sourceKind, setSourceKind] = useState<SourceKind>("paste");
  const [result, setResult] = useState<ExplainResult | null>(null);
  const [history, setHistory] = useState<StoredExplanation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const showFileList = files.length > 1 || sourceKind === "folder" || sourceKind === "zip";

  const activeFile = useMemo(
    () => files.find((file) => file.path === activePath) ?? null,
    [files, activePath],
  );

  useEffect(() => {
    void refreshHistory();
  }, []);

  async function refreshHistory() {
    try {
      const res = await fetch("/api/explain/history");
      const data = (await res.json()) as { explanations?: StoredExplanation[] };
      if (res.ok) setHistory(data.explanations ?? []);
    } catch {
      /* history is optional */
    }
  }

  function openFile(file: LoadedFile) {
    setActivePath(file.path);
    setCode(file.content);
    setResult(null);
    setError(null);
  }

  async function onPickFiles(list: FileList | null) {
    if (!list?.length) return;
    setHint(null);
    const loaded = await readFiles(Array.from(list));
    if (loaded.length === 0) {
      setError("No readable source files were found.");
      return;
    }
    setFiles(loaded);
    setSourceKind(loaded.length > 1 ? "folder" : "file");
    openFile(loaded[0]!);
  }

  async function onPickFolder() {
    setError(null);
    try {
      let selected: File[] = [];
      if (typeof window !== "undefined" && "showDirectoryPicker" in window) {
        selected = await pickFolderWithApi();
      } else {
        folderInputRef.current?.click();
        return;
      }
      if (selected.length === 0) {
        setHint("No readable source files were found in that folder.");
        return;
      }
      const loaded = await readFiles(selected);
      if (loaded.length === 0) {
        setError("No readable source files were found in that folder.");
        return;
      }
      setFiles(loaded);
      setSourceKind("folder");
      openFile(loaded[0]!);
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name !== "AbortError") setError("Could not read that folder.");
    }
  }

  async function onPickZip(file: File | undefined) {
    if (!file) return;
    const loaded = await readZip(file);
    if (loaded.length === 0) {
      setError("No readable source files were found in that zip.");
      return;
    }
    setFiles(loaded);
    setSourceKind("zip");
    openFile(loaded[0]!);
  }

  async function explainCurrent() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          filePath: activeFile?.path ?? activePath,
          sourceKind,
        }),
      });
      const data = (await res.json()) as ExplainResult & { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Explain failed.");
      setResult(data);
      await refreshHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Explain failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 lg:px-8">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">Code explainer</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">Explain my code</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Paste code, upload one file, or upload a folder. Open any file, then get a professional
          line-by-line lesson: what the line does, a student example, a real-world comparison, how
          it is used on the web, and why that pattern exists.
        </p>
      </header>

      <div className="mb-4 flex flex-wrap gap-2">
        <label className="cursor-pointer rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500">
          Upload file
          <input
            type="file"
            className="hidden"
            onChange={(e) => void onPickFiles(e.target.files)}
          />
        </label>
        <button
          type="button"
          onClick={() => void onPickFolder()}
          className="rounded-md border border-border px-3 py-2 text-xs font-medium"
        >
          Upload folder
        </button>
        <label className="cursor-pointer rounded-md border border-border px-3 py-2 text-xs font-medium">
          Upload .zip
          <input
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => void onPickZip(e.target.files?.[0])}
          />
        </label>
        <input
          ref={folderInputRef}
          type="file"
          multiple
          className="hidden"
          {...({ webkitdirectory: "", directory: "" } as React.InputHTMLAttributes<HTMLInputElement>)}
          onChange={(e) => {
            const filtered = filterFileList(e.target.files);
            void readFiles(filtered).then((loaded) => {
              if (loaded.length === 0) {
                setError("No readable source files were found in that folder.");
                return;
              }
              setFiles(loaded);
              setSourceKind("folder");
              openFile(loaded[0]!);
            });
          }}
        />
      </div>
      {hint ? <p className="mb-3 text-xs text-amber-700 dark:text-amber-300">{hint}</p> : null}

      <div className={`grid gap-4 ${showFileList ? "lg:grid-cols-[240px_1fr]" : ""}`}>
        {showFileList ? (
          <aside className="rounded-lg border border-border bg-card p-3">
            <p className="mb-2 text-xs font-semibold uppercase text-muted">Project files</p>
            <ul className="max-h-[28rem] space-y-1 overflow-y-auto">
              {files.map((file) => (
                <li key={file.path}>
                  <button
                    type="button"
                    onClick={() => openFile(file)}
                    className={`w-full rounded px-2 py-1.5 text-left font-mono text-xs ${
                      file.path === activePath
                        ? "bg-emerald-600 text-white"
                        : "hover:bg-background"
                    }`}
                  >
                    {file.path}
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}

        <section className="rounded-lg border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-xs text-accent">{activeFile?.path ?? activePath}</p>
            <button
              type="button"
              disabled={loading || !code.trim()}
              onClick={() => void explainCurrent()}
              className="explain-cta rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {loading ? "Explaining…" : "Explain my code"}
            </button>
          </div>
          <textarea
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setSourceKind(files.length ? sourceKind : "paste");
              setResult(null);
            }}
            spellCheck={false}
            className="min-h-[18rem] w-full rounded-md border border-border bg-background p-3 font-mono text-xs text-foreground"
          />
        </section>
      </div>

      {error ? (
        <p className="mt-4 rounded-md border border-red-400/40 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </p>
      ) : null}

      {result ? (
        <section className="mt-6 rounded-lg border border-border bg-card p-5">
          <h2 className="text-lg font-semibold">Line-by-line lesson</h2>
          <p className="mt-2 text-sm text-muted">{result.overview}</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted">
              {result.filePath} · {result.languageHint} · {result.engine === "ai" ? "AI tutor" : "Built-in tutor"}
              {result.truncated ? " · first 220 lines only" : ""}
            </p>
            <button
              type="button"
              onClick={() => downloadExplanation(result)}
              className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:border-accent"
            >
              Download code + explanation
            </button>
          </div>
          <ol className="mt-4 space-y-4">
            {result.lines.map((line) => (
              <li key={line.line} className="rounded-lg border border-border bg-background p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-accent">
                  Line {line.line}
                </p>
                <pre className="mt-2 overflow-x-auto rounded-md bg-card p-3 font-mono text-xs">
                  {line.code || " "}
                </pre>
                <div className="mt-3 space-y-3 text-sm">
                  <p>
                    <span className="font-semibold text-foreground">What this line does. </span>
                    {line.explanation}
                  </p>
                  {line.example ? (
                    <div>
                      <p className="font-semibold text-foreground">Student example</p>
                      <pre className="mt-1 overflow-x-auto rounded-md bg-card p-3 font-mono text-xs">
                        {line.example}
                      </pre>
                    </div>
                  ) : null}
                  {line.analogy ? (
                    <p>
                      <span className="font-semibold text-foreground">Real-world comparison. </span>
                      {line.analogy}
                    </p>
                  ) : null}
                  {line.webUse ? (
                    <p>
                      <span className="font-semibold text-foreground">How it is used on the web. </span>
                      {line.webUse}
                    </p>
                  ) : null}
                  {line.purpose ? (
                    <p>
                      <span className="font-semibold text-foreground">Purpose. </span>
                      {line.purpose}
                    </p>
                  ) : null}
                  {line.whyExample ? (
                    <p>
                      <span className="font-semibold text-foreground">Why this example helps. </span>
                      {line.whyExample}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Explanation history</h2>
        <p className="mt-1 text-xs text-muted">Only explanations from this browser are listed.</p>
        <ul className="mt-3 space-y-2">
          {history.length === 0 ? (
            <li className="rounded-md border border-border bg-card p-4 text-sm text-muted">
              No explanations yet.
            </li>
          ) : (
            history.map((item) => (
              <li
                key={item.explainId}
                className="rounded-md border border-border bg-card p-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    setResult(item);
                    setActivePath(item.filePath);
                    setCode(item.lines.map((line) => line.code).join("\n"));
                  }}
                  className="w-full text-left"
                >
                  <p className="font-mono text-xs text-accent">{item.filePath}</p>
                  <p className="mt-1 text-sm text-muted">{item.overview}</p>
                  <p className="mt-1 text-xs text-muted">{item.createdAt}</p>
                </button>
                <button
                  type="button"
                  onClick={() => downloadExplanation(item)}
                  className="mt-3 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                >
                  Download code + explanation
                </button>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}
