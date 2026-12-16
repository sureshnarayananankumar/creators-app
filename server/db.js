// Database adapter: uses PostgreSQL when DATABASE_URL is set (production / Render),
// otherwise an embedded Postgres (PGlite) stored in ./data for local development.
import fs from 'node:fs';
import path from 'node:path';

let impl;

export async function initDb() {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import('pg');
    const ssl = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) || process.env.PGSSL === 'disable'
      ? false
      : { rejectUnauthorized: false };
    // Optional: keep this app's tables in their own schema (e.g. when sharing a database).
    // The search_path is set as a connection startup option so every pooled connection uses it.
    const schema = process.env.PG_SCHEMA && /^[a-z_][a-z0-9_]*$/.test(process.env.PG_SCHEMA) ? process.env.PG_SCHEMA : null;
    const pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL, ssl, max: 10, idleTimeoutMillis: 60000, keepAlive: true,
      ...(schema ? { options: `-c search_path=${schema}` } : {}),
    });
    if (schema) {
      await pool.query(`CREATE SCHEMA IF NOT EXISTS ${schema}`);
      const { rows } = await pool.query('SELECT current_schema() AS s');
      console.log('[db] schema in use:', rows[0].s);
      const stray = await pool.query(
        `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1)`,
        [['users', 'otps', 'reset_tokens', 'availability', 'bookings', 'threads', 'messages', 'automations', 'posts', 'deals', 'payouts', 'lesson_progress']],
      );
      console.log('[db] same-named tables in public schema:', stray.rows.map((r) => r.table_name).join(', ') || 'none');
      // One-time fix: an early version created this app's tables in "public" on its first connection.
      // Move them into the app schema, but only if they are clearly this app's (same columns) and the
      // app-schema copies are empty. Other tables in "public" are never touched.
      if (stray.rows.length) await relocateFromPublic(pool, schema, stray.rows.map((r) => r.table_name));
    }
    impl = { query: (text, params) => pool.query(text, params) };
    console.log('[db] using PostgreSQL');
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = path.resolve(process.env.PGLITE_DIR || './data/pglite');
    fs.mkdirSync(dir, { recursive: true });
    const db = new PGlite(dir);
    impl = { query: (text, params) => db.query(text, params) };
    console.log('[db] using embedded PGlite at', dir);
  }
  await migrate();
}

export const q = (text, params = []) => impl.query(text, params);
export const one = async (text, params) => (await q(text, params)).rows[0] || null;
export const all = async (text, params) => (await q(text, params)).rows;

async function migrate() {
  const stmts = [
    `CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      password_hash TEXT,
      first_name TEXT,
      last_name TEXT,
      username TEXT UNIQUE,
      avatar TEXT,
      site_color TEXT DEFAULT 'purple',
      site_font TEXT DEFAULT 'Geist',
      onboarded BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS otps (
      phone TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      attempts INT DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS reset_tokens (
      token TEXT PRIMARY KEY,
      user_id INT REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS availability (
      user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      timezone TEXT DEFAULT 'Asia/Kolkata',
      weekly JSONB,
      unavailable JSONB DEFAULT '[]',
      rules JSONB,
      pricing JSONB,
      configured BOOLEAN DEFAULT FALSE,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS bookings (
      id SERIAL PRIMARY KEY,
      creator_id INT REFERENCES users(id) ON DELETE CASCADE,
      fan_name TEXT NOT NULL,
      fan_handle TEXT,
      fan_email TEXT,
      kind TEXT DEFAULT 'fan',
      call_type TEXT DEFAULT 'video',
      duration INT DEFAULT 30,
      price INT DEFAULT 0,
      starts_at TIMESTAMPTZ NOT NULL,
      message TEXT,
      status TEXT DEFAULT 'pending',
      decline_reason TEXT,
      decline_message TEXT,
      prior_calls INT DEFAULT 0,
      fan_since TEXT,
      is_demo BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS bookings_creator_idx ON bookings(creator_id, starts_at)`,
  ];
  for (const s of stmts) await q(s);
}

const APP_TABLES = ['users', 'otps', 'reset_tokens', 'availability', 'bookings', 'threads', 'messages', 'automations', 'posts', 'deals', 'payouts', 'lesson_progress'];

async function relocateFromPublic(pool, schema, found) {
  const sig = await pool.query("SELECT string_agg(column_name, ',' ORDER BY column_name) AS c FROM information_schema.columns WHERE table_schema='public' AND table_name='users'");
  const ours = ['avatar', 'created_at', 'email', 'first_name', 'id', 'last_name', 'onboarded', 'password_hash', 'phone', 'site_color', 'site_font', 'username'];
  const cols = (sig.rows[0].c || '').split(',');
  if (!ours.every((c) => cols.includes(c))) { console.log('[db] public.users is not this app\'s table — leaving public schema alone'); return; }
  const toMove = APP_TABLES.filter((t) => found.includes(t));
  for (const t of toMove) {
    const exists = (await pool.query('SELECT to_regclass($1) IS NOT NULL AS e', [`${schema}.${t}`])).rows[0].e;
    if (exists) {
      const n = (await pool.query(`SELECT COUNT(*)::int AS n FROM ${schema}.${t}`)).rows[0].n;
      if (n > 0) { console.log(`[db] ${schema}.${t} already has data — not relocating`); return; }
    }
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Drop the empty app-schema copies (children first), then move the real tables across.
    for (const t of [...toMove].reverse()) await client.query(`DROP TABLE IF EXISTS ${schema}.${t} CASCADE`);
    for (const t of toMove) await client.query(`ALTER TABLE public.${t} SET SCHEMA ${schema}`);
    await client.query('COMMIT');
    console.log(`[db] moved ${toMove.length} app tables from public to ${schema}: ${toMove.join(', ')}`);
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('[db] relocation failed, rolled back:', e.message);
  } finally {
    client.release();
  }
}
