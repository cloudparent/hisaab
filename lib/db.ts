import type { Pool } from 'pg';

type Row = Record<string, any>;
type Db = { query<T = Row>(text: string, params?: unknown[]): Promise<T[]> };

const SCHEMA = `
BEGIN;
SELECT pg_advisory_xact_lock(4207);
CREATE TABLE IF NOT EXISTS workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS recurring (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  note text NOT NULL, category text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('in','out')),
  amount integer NOT NULL CHECK (amount > 0),
  day integer NOT NULL CHECK (day BETWEEN 1 AND 28),
  next_date date NOT NULL
);
CREATE TABLE IF NOT EXISTS transactions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_id uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  recurring_id uuid REFERENCES recurring ON DELETE SET NULL,
  date date NOT NULL, note text NOT NULL, category text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('in','out')),
  amount integer NOT NULL CHECK (amount > 0),
  UNIQUE (recurring_id, date)
);
CREATE INDEX IF NOT EXISTS transactions_by_date ON transactions (workspace_id, date);
CREATE TABLE IF NOT EXISTS budgets (
  workspace_id uuid NOT NULL REFERENCES workspaces ON DELETE CASCADE,
  category text NOT NULL, amount integer NOT NULL CHECK (amount > 0),
  PRIMARY KEY (workspace_id, category)
);
CREATE TABLE IF NOT EXISTS insights (
  workspace_id uuid PRIMARY KEY REFERENCES workspaces ON DELETE CASCADE,
  body jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS usage (
  day date NOT NULL, key text NOT NULL, count integer NOT NULL, PRIMARY KEY (day, key)
);
CREATE TABLE IF NOT EXISTS job_runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ran_at timestamptz NOT NULL DEFAULT now(), posted integer NOT NULL, removed integer NOT NULL
);
COMMIT;`;

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import('pg');
    const pool: Pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10_000 });
    pool.on('error', (e) => console.error('Idle database connection failed:', e.message));
    await pool.query(SCHEMA);
    return { query: async (t, p) => (await pool.query(t, p as any[])).rows as any };
  }
  if (process.env.VERCEL) throw new Error('DATABASE_URL is missing. Connect a Postgres database in Vercel, then redeploy.');
  const { PGlite } = await import('@electric-sql/pglite');
  const lite = new PGlite(process.env.PGLITE_DIR || './.pglite');
  await lite.exec(SCHEMA);
  return { query: async (t, p) => (await lite.query(t, p as any[])).rows as any };
}

const store = globalThis as unknown as { hisaabDb?: Promise<Db> };

export async function query<T = Row>(text: string, params?: unknown[]): Promise<T[]> {
  store.hisaabDb ??= connect().catch((e) => { store.hisaabDb = undefined; throw e; });
  return (await store.hisaabDb).query<T>(text, params);
}

/** Adds one to today's count and reports whether it is still within the limit. */
export async function withinLimit(key: string, limit: number, day: string): Promise<boolean> {
  const [row] = await query<{ count: number }>(
    `INSERT INTO usage (day, key, count) VALUES ($1::date, $2, 1)
     ON CONFLICT (day, key) DO UPDATE SET count = usage.count + 1 RETURNING count`, [day, key]);
  return row.count <= limit;
}
