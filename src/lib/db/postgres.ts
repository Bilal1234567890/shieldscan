import { neon } from "@neondatabase/serverless";
import type { ScanResponse, StoredScan } from "@/lib/types";

let schemaReady: Promise<void> | null = null;

function sql() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

async function ensureSchema(): Promise<void> {
  const db = sql();
  await db`
    CREATE TABLE IF NOT EXISTS scans (
      scan_id TEXT PRIMARY KEY,
      visitor_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      payload JSONB NOT NULL
    )
  `;
  await db`
    CREATE INDEX IF NOT EXISTS idx_scans_visitor_created
    ON scans (visitor_id, created_at DESC)
  `;
}

function ready(): Promise<void> {
  if (!schemaReady) schemaReady = ensureSchema();
  return schemaReady;
}

export function postgresEnabled(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export async function persistScanPostgres(
  result: ScanResponse,
  kind: StoredScan["kind"],
  visitorId: string,
): Promise<StoredScan> {
  await ready();
  const db = sql();
  const record: StoredScan = {
    ...result,
    createdAt: new Date().toISOString(),
    kind,
    visitorId,
  };
  await db`
    INSERT INTO scans (scan_id, visitor_id, kind, created_at, payload)
    VALUES (
      ${record.scanId},
      ${visitorId},
      ${kind},
      ${record.createdAt},
      ${JSON.stringify(record)}
    )
    ON CONFLICT (scan_id) DO UPDATE SET payload = EXCLUDED.payload
  `;
  return record;
}

export async function listScansPostgres(
  visitorId: string,
  limit = 50,
): Promise<StoredScan[]> {
  await ready();
  const db = sql();
  const rows = await db`
    SELECT payload
    FROM scans
    WHERE visitor_id = ${visitorId}
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
  return rows.map((r) => r.payload as StoredScan);
}

export async function getScanForVisitorPostgres(
  scanId: string,
  visitorId: string,
): Promise<StoredScan | null> {
  await ready();
  const db = sql();
  const rows = await db`
    SELECT payload
    FROM scans
    WHERE scan_id = ${scanId} AND visitor_id = ${visitorId}
    LIMIT 1
  `;
  if (rows.length === 0) return null;
  return rows[0]!.payload as StoredScan;
}