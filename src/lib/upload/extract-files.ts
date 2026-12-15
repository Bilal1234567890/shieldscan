import JSZip from "jszip";

const SCAN_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".go",
  ".rs",
  ".java",
  ".php",
  ".rb",
  ".vue",
  ".html",
  ".htm",
  ".css",
  ".scss",
  ".json",
  ".env",
  ".yml",
  ".yaml",
  ".sql",
  ".sh",
  ".md",
]);

const SKIP_PREFIXES = ["node_modules/", ".git/", "dist/", "build/", ".next/"];

export function isScannablePath(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/").toLowerCase();
  if (SKIP_PREFIXES.some((p) => normalized.includes(p))) return false;
  const dot = normalized.lastIndexOf(".");
  if (dot < 0) return false;
  return SCAN_EXTENSIONS.has(normalized.slice(dot));
}

export async function extractZipToFiles(buffer: ArrayBuffer): Promise<{ path: string; content: string }[]> {
  const zip = await JSZip.loadAsync(buffer);
  const files: { path: string; content: string }[] = [];

  for (const [path, entry] of Object.entries(zip.files)) {
    if (entry.dir || !isScannablePath(path)) continue;
    try {
      const content = await entry.async("string");
      if (content.length > 120_000) continue;
      files.push({ path, content });
    } catch {
      /* binary skip */
    }
    if (files.length >= 80) break;
  }
  return files;
}

export function filterFormFiles(
  items: { path: string; content: string }[],
): { path: string; content: string }[] {
  return items.filter((f) => isScannablePath(f.path)).slice(0, 80);
}