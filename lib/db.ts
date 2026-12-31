import { Pool, types, type PoolClient } from "pg";

types.setTypeParser(20, Number); // count(*) comes back as int8

const g = globalThis as unknown as { pool?: Pool; ready?: Promise<void> };

function pool(): Pool {
  if (!g.pool) {
    const connectionString = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    g.pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000 });
    g.pool.on("error", (e) => console.error("idle database connection failed", e.message));
  }
  return g.pool;
}

const SCHEMA = `
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique, name text not null, pass text not null,
  mcp_key text not null unique, created_at timestamptz not null default now()
);
create table if not exists sessions (
  token_hash text primary key, user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create table if not exists events (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references users on delete cascade,
  name text not null, date text not null, timezone text not null, venue text not null default '',
  published boolean not null default false, created_via text not null default 'app',
  created_at timestamptz not null default now()
);
create index if not exists events_user on events (user_id);
create table if not exists vendors (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references events on delete cascade,
  name text not null, role text not null default '', phone text not null default '',
  token text not null unique, created_at timestamptz not null default clock_timestamp()
);
create index if not exists vendors_event on vendors (event_id);
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references events on delete cascade,
  vendor_id uuid references vendors on delete set null,
  title text not null, notes text not null default '', location text not null default '',
  planned_min int not null, start_min int not null, duration_min int not null,
  done_at timestamptz, created_at timestamptz not null default clock_timestamp()
);
create index if not exists tasks_event on tasks (event_id);
create index if not exists tasks_vendor on tasks (vendor_id);
create table if not exists activity (
  id uuid primary key default gen_random_uuid(), event_id uuid not null references events on delete cascade,
  at timestamptz not null default clock_timestamp(), text text not null
);
create index if not exists activity_event on activity (event_id, at desc);
`;

async function transaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("begin");
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

// Creates the tables on first use, so a fresh database needs no setup step.
function ready(): Promise<void> {
  g.ready ??= transaction(async (c) => {
    await c.query("select pg_advisory_xact_lock(727001)");
    await c.query(SCHEMA);
  }).catch((e) => {
    g.ready = undefined;
    throw e;
  });
  return g.ready;
}

export async function q<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  await ready();
  return (await pool().query(sql, params)).rows as T[];
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  return transaction(fn);
}
