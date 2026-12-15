import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import type { ScanResponse, StoredScan } from "@/lib/types";

interface DatabaseFile {
  scans: StoredScan[];
}

const defaultDb: DatabaseFile = { scans: [] };

function dbPath(): string {
  const base = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
  return path.join(base, "bms-alpha-db.json");
}

async function load(): Promise<DatabaseFile> {
  try {
    const raw = await readFile(dbPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<DatabaseFile>;
    return { scans: parsed.scans ?? [] };
  } catch {
    return { scans: [] };
  }
}

async function save(db: DatabaseFile): Promise<void> {
  const file = dbPath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(db, null, 2), "utf8");
}

export async function persistScan(
  result: ScanResponse,
  kind: StoredScan["kind"],
  visitorId: string,
): Promise<StoredScan> {
  const db = await load();
  const record: StoredScan = {
    ...result,
    createdAt: new Date().toISOString(),
    kind,
    visitorId,
  };
  db.scans.unshift(record);
  db.scans = db.scans.slice(0, 1000);
  await save(db);
  return record;
}

export async function listScans(visitorId: string, limit = 50): Promise<StoredScan[]> {
  const db = await load();
  return db.scans.filter((s) => s.visitorId === visitorId).slice(0, limit);
}

export async function getScanForVisitor(
  id: string,
  visitorId: string,
): Promise<StoredScan | null> {
  const db = await load();
  const scan = db.scans.find((s) => s.scanId === id);
  if (!scan || scan.visitorId !== visitorId) return null;
  return scan;
}