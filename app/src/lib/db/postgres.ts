import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import { Pool } from "pg";

export type DatabaseStatus = {
  configured: boolean;
  connected: boolean;
  provider: string;
  mode: "postgresql" | "local_json";
  transport?: "https" | "tcp";
  error?: string;
};

type NeonQueryFn = NeonQueryFunction<false, false>;

type PgGlobal = typeof globalThis & {
  __myagentsPgPool?: Pool;
  __myagentsNeonSql?: NeonQueryFn;
  __myagentsPgUrl?: string;
  __myagentsPgSchemaReady?: Promise<void>;
};

const g = globalThis as PgGlobal;

export function getDatabaseUrl(): string | undefined {
  const raw =
    process.env.DATABASE_URL?.trim() || process.env.DATABASE_URL_POOLED?.trim();
  if (!raw) return undefined;
  return raw.replace(/^["']|["']$/g, "");
}

export function isPostgresConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

function isNeonUrl(url?: string): boolean {
  return Boolean(url && /neon\.tech/i.test(url));
}

function detectProviderName(url?: string): string {
  if (!url) return "Local JSON (app/data/)";
  const lower = url.toLowerCase();
  if (lower.includes("neon.tech")) return "Neon PostgreSQL (HTTPS)";
  if (lower.includes("supabase.co") || lower.includes("supabase.com")) {
    return "Supabase PostgreSQL";
  }
  if (lower.includes("localhost") || lower.includes("127.0.0.1")) {
    return "Local PostgreSQL";
  }
  return "Cloud PostgreSQL";
}

function getNeonClient(url: string): NeonQueryFn {
  if (g.__myagentsNeonSql && g.__myagentsPgUrl === url) {
    return g.__myagentsNeonSql;
  }
  const sql = neon(url);
  g.__myagentsNeonSql = sql;
  g.__myagentsPgUrl = url;
  g.__myagentsPgSchemaReady = undefined;
  return sql;
}

function getTcpPool(url: string): Pool {
  if (g.__myagentsPgPool && g.__myagentsPgUrl === url) {
    return g.__myagentsPgPool;
  }

  const isLocal =
    /localhost|127\.0\.0\.1/i.test(url) && !/sslmode=require/i.test(url);

  const pool = new Pool({
    connectionString: url,
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 12_000,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  });

  g.__myagentsPgPool = pool;
  g.__myagentsPgUrl = url;
  g.__myagentsPgSchemaReady = undefined;
  return pool;
}

async function runQuery<T extends Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const url = getDatabaseUrl();
  if (!url) throw new Error("DATABASE_URL belum dikonfigurasi");

  // Use Neon's HTTPS SQL endpoint (port 443) so it works behind ANY Wi-Fi/office firewall
  if (isNeonUrl(url)) {
    const sql = getNeonClient(url);
    const rows = await sql.query(text, params);
    return rows as unknown as T[];
  }

  const pool = getTcpPool(url);
  const res = await pool.query<T>(text, params);
  return res.rows;
}

async function ensureSchema(): Promise<void> {
  if (!g.__myagentsPgSchemaReady) {
    g.__myagentsPgSchemaReady = (async () => {
      await runQuery(`
        CREATE TABLE IF NOT EXISTS myagents_kv_store (
          store_key TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await runQuery(`
        CREATE TABLE IF NOT EXISTS myagents_projects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          category TEXT NOT NULL DEFAULT 'business',
          status TEXT NOT NULL DEFAULT 'active',
          progress INTEGER NOT NULL DEFAULT 0,
          target_date TEXT,
          assigned_agents JSONB NOT NULL DEFAULT '["assistant"]'::jsonb,
          milestones JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })().catch((err) => {
      g.__myagentsPgSchemaReady = undefined;
      throw err;
    });
  }
  await g.__myagentsPgSchemaReady;
}

export async function getDatabaseStatus(): Promise<DatabaseStatus> {
  const url = getDatabaseUrl();
  const provider = detectProviderName(url);

  if (!url) {
    return {
      configured: false,
      connected: false,
      provider,
      mode: "local_json",
    };
  }

  const transport = isNeonUrl(url) ? "https" : "tcp";

  try {
    await ensureSchema();
    await runQuery("SELECT 1 AS ok");
    return {
      configured: true,
      connected: true,
      provider,
      mode: "postgresql",
      transport,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      provider,
      mode: "local_json",
      transport,
      error: err instanceof Error ? err.message : "Gagal terhubung ke PostgreSQL",
    };
  }
}

export async function readPgDocument<T>(storeKey: string): Promise<T | null> {
  if (!isPostgresConfigured()) return null;
  await ensureSchema();
  const rows = await runQuery<{ payload: T }>(
    "SELECT payload FROM myagents_kv_store WHERE store_key = $1 LIMIT 1",
    [storeKey],
  );
  return rows[0]?.payload ?? null;
}

export async function writePgDocument<T>(storeKey: string, payload: T): Promise<void> {
  if (!isPostgresConfigured()) return;
  await ensureSchema();
  await runQuery(
    `INSERT INTO myagents_kv_store (store_key, payload, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (store_key)
     DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
    [storeKey, JSON.stringify(payload)],
  );
}

export type RelationalProjectRow = {
  id: string;
  name: string;
  description: string;
  category: string;
  status: string;
  progress: number;
  targetDate?: string;
  assignedAgents: string[];
  milestones: Array<{ id: string; title: string; done: boolean }>;
  createdAt: string;
  updatedAt: string;
};

export async function readPgProjects(): Promise<RelationalProjectRow[] | null> {
  if (!isPostgresConfigured()) return null;
  await ensureSchema();
  const rows = await runQuery<{
    id: string;
    name: string;
    description: string;
    category: string;
    status: string;
    progress: number;
    target_date: string | null;
    assigned_agents: string[];
    milestones: Array<{ id: string; title: string; done: boolean }>;
    created_at: Date | string;
    updated_at: Date | string;
  }>("SELECT * FROM myagents_projects ORDER BY updated_at DESC, created_at DESC");

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description || "",
    category: r.category || "business",
    status: r.status || "active",
    progress: Number(r.progress ?? 0),
    targetDate: r.target_date || undefined,
    assignedAgents: Array.isArray(r.assigned_agents) ? r.assigned_agents : ["assistant"],
    milestones: Array.isArray(r.milestones) ? r.milestones : [],
    createdAt:
      r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    updatedAt:
      r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
  }));
}

export async function syncPgProjects(projects: RelationalProjectRow[]): Promise<void> {
  if (!isPostgresConfigured()) return;
  await ensureSchema();

  const ids = projects.map((p) => p.id);
  if (ids.length === 0) {
    await runQuery("DELETE FROM myagents_projects");
  } else {
    await runQuery("DELETE FROM myagents_projects WHERE NOT (id = ANY($1::text[]))", [
      ids,
    ]);
  }

  for (const p of projects) {
    await runQuery(
      `INSERT INTO myagents_projects (
        id, name, description, category, status, progress,
        target_date, assigned_agents, milestones, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10,$11)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        description = EXCLUDED.description,
        category = EXCLUDED.category,
        status = EXCLUDED.status,
        progress = EXCLUDED.progress,
        target_date = EXCLUDED.target_date,
        assigned_agents = EXCLUDED.assigned_agents,
        milestones = EXCLUDED.milestones,
        updated_at = EXCLUDED.updated_at`,
      [
        p.id,
        p.name,
        p.description || "",
        p.category || "business",
        p.status || "active",
        Number(p.progress ?? 0),
        p.targetDate || null,
        JSON.stringify(p.assignedAgents ?? ["assistant"]),
        JSON.stringify(p.milestones ?? []),
        p.createdAt || new Date().toISOString(),
        p.updatedAt || new Date().toISOString(),
      ],
    );
  }
}
