import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { neon } from "@neondatabase/serverless";
import type { ExplainResult, StoredExplanation } from "@/lib/explain/types";

interface ExplainDatabaseFile {
  explanations: StoredExplanation[];
}

let schemaReady: Promise<void> | null = null;

function postgresEnabled(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim());
}

function connectionString(): string {
  const url = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  return url;
}

function isServerlessRuntime(): boolean {
  if (process.env.VERCEL === "1" || process.env.VERCEL_ENV) return true;
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) return true;
  const cwd = process.cwd();
  return cwd === "/var/task" || cwd.startsWith("/var/task/");
}

function dbPath(): string {
  const base = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
  return path.join(base, "bms-explain-db.json");
}

async function ensureSchema(): Promise<void> {
  const db = neon(connectionString());
  await db`
    CREATE TABLE IF NOT EXISTS code_explanations (
      explain_id TEXT PRIMARY KEY,
      visitor_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      payload JSONB NOT NULL
    )
  `;
  await db`
    CREATE INDEX IF NOT EXISTS idx_explanations_visitor_created
    ON code_explanations (visitor_id, created_at DESC)
  `;
}

function ready(): Promise<void> {
  if (!schemaReady) schemaReady = ensureSchema();
  return schemaReady;
}

async function loadJson(): Promise<ExplainDatabaseFile> {
  try {
    const raw = await readFile(dbPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<ExplainDatabaseFile>;
    return { explanations: parsed.explanations ?? [] };
  } catch {
    return { explanations: [] };
  }
}

async function saveJson(db: ExplainDatabaseFile): Promise<void> {
  if (isServerlessRuntime()) return;
  const file = dbPath();
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(db, null, 2), "utf8");
}

export async function persistExplanation(
  result: ExplainResult,
  visitorId: string,
): Promise<StoredExplanation> {
  const record: StoredExplanation = { ...result, visitorId };

  if (postgresEnabled()) {
    await ready();
    const db = neon(connectionString());
    await db`
      INSERT INTO code_explanations (explain_id, visitor_id, created_at, payload)
      VALUES (${record.explainId}, ${visitorId}, ${record.createdAt}, ${JSON.stringify(record)})
      ON CONFLICT (explain_id) DO UPDATE SET payload = EXCLUDED.payload
    `;
    return record;
  }

  if (isServerlessRuntime()) return record;

  const db = await loadJson();
  db.explanations.unshift(record);
  db.explanations = db.explanations.slice(0, 400);
  await saveJson(db);
  return record;
}

export async function listExplanations(
  visitorId: string,
  limit = 40,
): Promise<StoredExplanation[]> {
  if (postgresEnabled()) {
    await ready();
    const db = neon(connectionString());
    const rows = await db`
      SELECT payload
      FROM code_explanations
      WHERE visitor_id = ${visitorId}
      ORDER BY created_at DESC
      LIMIT ${limit}
    `;
    return rows.map((row) => {
      const raw = row.payload;
      return (typeof raw === "string" ? JSON.parse(raw) : raw) as StoredExplanation;
    });
  }

  const db = await loadJson();
  return db.explanations.filter((item) => item.visitorId === visitorId).slice(0, limit);
}
