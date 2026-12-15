import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import type { ScanResponse, StoredScan } from "@/lib/types";
import {
  getScanForVisitorPostgres,
  listScansPostgres,
  persistScanPostgres,
  postgresEnabled,
} from "@/lib/db/postgres";

interface DatabaseFile {
  scans: StoredScan[];
}

function dbPath(): string {
  const base = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
  return path.join(base, "bms-alpha-db.json");
}

async function loadJson(): Promise<DatabaseFile> {
  try {
    const raw = await readFile(dbPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<DatabaseFile>;
    return { scans: parsed.scans ?? [] };
  } catch {
    return { scans: [] };
  }
}

async function saveJson(db: DatabaseFile): Promise<void> {
  if (!canWriteJsonLocally()) return;
  const file = dbPath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(db, null, 2), "utf8");
}

/** Vercel/Lambda have a read-only filesystem except /tmp — never write JSON history there. */
function isServerlessRuntime(): boolean {
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) return true;
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) return true;
  const cwd = process.cwd();
  return cwd === "/var/task" || cwd.startsWith("/var/task/");
}

function canWriteJsonLocally(): boolean {
  return !isServerlessRuntime();
}

export async function persistScan(
  result: ScanResponse,
  kind: StoredScan["kind"],
  visitorId: string,
): Promise<StoredScan> {
  const record: StoredScan = {
    ...result,
    createdAt: new Date().toISOString(),
    kind,
    visitorId,
  };

  if (postgresEnabled()) {
    return persistScanPostgres(result, kind, visitorId);
  }

  if (!canWriteJsonLocally()) {
    return record;
  }

  const db = await loadJson();
  db.scans.unshift(record);
  db.scans = db.scans.slice(0, 1000);
  await saveJson(db);
  return record;
}

export async function listScans(visitorId: string, limit = 50): Promise<StoredScan[]> {
  if (postgresEnabled()) {
    return listScansPostgres(visitorId, limit);
  }
  const db = await loadJson();
  return db.scans.filter((s) => s.visitorId === visitorId).slice(0, limit);
}

export async function getScanForVisitor(
  id: string,
  visitorId: string,
): Promise<StoredScan | null> {
  if (postgresEnabled()) {
    return getScanForVisitorPostgres(id, visitorId);
  }
  const db = await loadJson();
  const scan = db.scans.find((s) => s.scanId === id);
  if (!scan || scan.visitorId !== visitorId) return null;
  return scan;
}