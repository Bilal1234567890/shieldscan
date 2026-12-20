import type { SecurityFinding } from "@/lib/types";

const RUST_URL = process.env.RUST_SCANNER_URL?.replace(/\/$/, "");

export function rustScannerConfigured(): boolean {
  return Boolean(RUST_URL);
}

export async function scanCodeWithRust(
  code: string,
  filename?: string,
): Promise<SecurityFinding[]> {
  if (!RUST_URL) return [];

  const response = await fetch(`${RUST_URL}/scan/code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, filename }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`Rust scanner error (${response.status})`);
  }

  const data = (await response.json()) as { findings?: SecurityFinding[] };
  return (data.findings ?? []).map((f) => ({
    ...f,
    detector: "rust-engine" as const,
    filePath: f.filePath?.trim() || filename,
  }));
}