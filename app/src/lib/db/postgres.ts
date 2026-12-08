import { Pool } from "pg";

export type DatabaseStatus = {
  configured: boolean;
  connected: boolean;
  provider: string;
  mode: "postgresql" | "local_json";
  error?: string;
};

type PgGlobal = typeof globalThis & {
  __myagentsPgPool?: Pool;
  __myagentsPgUrl?: string;
  __myagentsPgSchemaReady?: Promise<void>;
};

const g = globalThis as PgGlobal;

export function getDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) return undefined;
  return raw.replace(/^["']|["']$/g, "");
}

export function isPostgresConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}

function detectProviderName(url?: string): string {
  if (!url) return "Local JSON (app/data/)";
  const lower = url.toLowerCase();
  if (lower.includes("neon.tech")) return "Neon PostgreSQL";
  if (lower.includes("supabase.co") || lower.includes("supabase.com")) {
    return "Supabase PostgreSQL";
  }
  if (lower.includes("localhost") || lower.includes("127.0.0.1")) {
    return "Local PostgreSQL";
  }
  return "Cloud PostgreSQL";
}

function getPool(): Pool | null {
  const url = getDatabaseUrl();
  if (!url) return null;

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

async function ensureSchema(pool: Pool): Promise<void> {
  if (!g.__myagentsPgSchemaReady) {
    g.__myagentsPgSchemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS myagents_kv_store (
          store_key TEXT PRIMARY KEY,
          payload JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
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

  try {
    const pool = getPool();
    if (!pool) {
      return {
        configured: false,
        connected: false,
        provider,
        mode: "local_json",
      };
    }
    await ensureSchema(pool);
    await pool.query("SELECT 1");
    return {
      configured: true,
      connected: true,
      provider,
      mode: "postgresql",
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      provider,
      mode: "local_json",
      error: err instanceof Error ? err.message : "Gagal terhubung ke PostgreSQL",
    };
  }
}

export async function readPgDocument<T>(storeKey: string): Promise<T | null> {
  const pool = getPool();
  if (!pool) return null;
  await ensureSchema(pool);
  const res = await pool.query<{ payload: T }>(
    "SELECT payload FROM myagents_kv_store WHERE store_key = $1 LIMIT 1",
    [storeKey],
  );
  return res.rows[0]?.payload ?? null;
}

export async function writePgDocument<T>(storeKey: string, payload: T): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  await ensureSchema(pool);
  await pool.query(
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
  const pool = getPool();
  if (!pool) return null;
  await ensureSchema(pool);
  const res = await pool.query<{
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

  return res.rows.map((r) => ({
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
  const pool = getPool();
  if (!pool) return;
  await ensureSchema(pool);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const ids = projects.map((p) => p.id);
    if (ids.length === 0) {
      await client.query("DELETE FROM myagents_projects");
    } else {
      await client.query("DELETE FROM myagents_projects WHERE NOT (id = ANY($1::text[]))", [
        ids,
      ]);
    }

    for (const p of projects) {
      await client.query(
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
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
