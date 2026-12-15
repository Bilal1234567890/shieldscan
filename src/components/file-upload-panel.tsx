"use client";

import { useRef, useState } from "react";
import {
  filterFileList,
  MAX_FOLDER_FILES,
  pickFolderWithApi,
} from "@/lib/upload/client-folder";

export function FileUploadPanel({
  onFilesReady,
  disabled,
}: {
  onFilesReady: (files: File[], zip: File | null) => void;
  disabled?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const zipRef = useRef<HTMLInputElement>(null);
  const [summary, setSummary] = useState<string>("No files selected");
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function applySelection(files: File[], zip: File | null, label: string) {
    setSummary(`${label}: ${files.length} scannable file(s)${zip ? " + zip" : ""}`);
    onFilesReady(files, zip);
  }

  function onFilesChange(list: FileList | null) {
    if (!list?.length) return;
    const files = Array.from(list);
    const zip = files.find((f) => f.name.toLowerCase().endsWith(".zip")) ?? null;
    const nonZip = files.filter((f) => f !== zip);
    applySelection(nonZip, zip, "Files");
    if (fileRef.current) fileRef.current.value = "";
  }

  function onFolderChange(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    setHint("Reading folder in background…");
    window.setTimeout(() => {
      try {
        const filtered = filterFileList(list);
        if (filtered.length === 0) {
          setHint("No supported source files in this folder. Try a project root or use .zip.");
        } else if (list.length > MAX_FOLDER_FILES) {
          setHint(
            `Large folder detected — only the first ${MAX_FOLDER_FILES} scannable files are used. Prefer .zip for full projects.`,
          );
        } else {
          setHint(null);
        }
        applySelection(filtered, null, "Folder");
      } finally {
        setBusy(false);
        if (folderRef.current) folderRef.current.value = "";
      }
    }, 0);
  }

  async function onChooseFolder() {
    setHint(null);
    if (typeof window !== "undefined" && "showDirectoryPicker" in window) {
      try {
        setBusy(true);
        const files = await pickFolderWithApi();
        if (files.length === 0) {
          setHint("No scannable files in that folder.");
        } else {
          applySelection(files, null, "Folder (picker)");
        }
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name !== "AbortError") {
          setHint("Folder picker failed. Try .zip upload instead.");
        }
      } finally {
        setBusy(false);
      }
      return;
    }
    folderRef.current?.click();
  }

  return (
    <div className="rounded-lg border border-dashed border-border bg-card p-5">
      <p className="text-sm font-medium text-foreground">Upload project files</p>
      <p className="mt-1 text-xs text-muted">
        Files, folders, or .zip archives. Folders are limited to {MAX_FOLDER_FILES} source files so
        the browser stays stable — for large repos, zip the project first.
      </p>
      <p className="mt-3 text-xs font-mono text-muted">{summary}</p>
      {hint ? <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{hint}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => fileRef.current?.click()}
          className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
        >
          Choose files
        </button>
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => void onChooseFolder()}
          className="rounded-md border border-border px-3 py-2 text-xs font-medium disabled:opacity-50"
        >
          {busy ? "Reading…" : "Choose folder"}
        </button>
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => zipRef.current?.click()}
          className="rounded-md border border-border px-3 py-2 text-xs font-medium disabled:opacity-50"
        >
          Upload .zip
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        multiple
        className="hidden"
        accept=".ts,.tsx,.js,.jsx,.py,.go,.rs,.java,.html,.css,.json,.env,.zip,.yml,.yaml,.sql,.php,.vue"
        onChange={(e) => onFilesChange(e.target.files)}
      />
      <input
        ref={folderRef}
        type="file"
        multiple
        className="hidden"
        {...({ webkitdirectory: "", directory: "" } as React.InputHTMLAttributes<HTMLInputElement>)}
        onChange={(e) => onFolderChange(e.target.files)}
      />
      <input
        ref={zipRef}
        type="file"
        className="hidden"
        accept=".zip,application/zip"
        onChange={(e) => {
          const z = e.target.files?.[0];
          if (z) applySelection([], z, "Zip");
          if (zipRef.current) zipRef.current.value = "";
        }}
      />
    </div>
  );
}