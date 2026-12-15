const SCAN_EXT =
  /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|php|rb|vue|html|htm|css|scss|json|yml|yaml|sql|sh|md|env)$/i;

const SKIP_PARTS = [
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  "coverage",
  "__pycache__",
];

export const MAX_FOLDER_FILES = 80;

export function isScannableClientPath(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, "/").toLowerCase();
  if (SKIP_PARTS.some((p) => normalized.includes(`/${p}/`) || normalized.startsWith(`${p}/`))) {
    return false;
  }
  return SCAN_EXT.test(normalized);
}

/** Read folder via File System Access API — avoids webkitdirectory tab crashes on large trees. */
export async function pickFolderWithApi(): Promise<File[]> {
  if (typeof window === "undefined" || !("showDirectoryPicker" in window)) {
    return [];
  }

  const dirHandle = await (
    window as Window & {
      showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
    }
  ).showDirectoryPicker();

  const collected: File[] = [];

  async function walk(handle: FileSystemDirectoryHandle, prefix: string) {
    if (collected.length >= MAX_FOLDER_FILES) return;
    const iterable = handle as FileSystemDirectoryHandle & {
      entries: () => AsyncIterableIterator<[string, FileSystemHandle]>;
    };
    for await (const [name, entry] of iterable.entries()) {
      if (collected.length >= MAX_FOLDER_FILES) break;
      const path = prefix ? `${prefix}/${name}` : name;
      if (entry.kind === "directory") {
        if (SKIP_PARTS.includes(name)) continue;
        await walk(entry as FileSystemDirectoryHandle, path);
      } else if (isScannableClientPath(path)) {
        const file = await (entry as FileSystemFileHandle).getFile();
        if (file.size < 120_000) {
          Object.defineProperty(file, "webkitRelativePath", { value: path, configurable: true });
          collected.push(file);
        }
      }
    }
  }

  await walk(dirHandle, dirHandle.name);
  return collected;
}

export function filterFileList(list: FileList | null): File[] {
  if (!list?.length) return [];
  const files = Array.from(list);
  const filtered = files.filter((f) => {
    const path = f.webkitRelativePath || f.name;
    return isScannableClientPath(path);
  });
  return filtered.slice(0, MAX_FOLDER_FILES);
}