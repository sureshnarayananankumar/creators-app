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
      // Read-only diagnostics: who owns the public tables and how many rows each schema holds.
      if (stray.rows.length) {
        const cols = await pool.query("SELECT string_agg(column_name, ',' ORDER BY ordinal_position) AS c FROM information_schema.columns WHERE table_schema='public' AND table_name='users'");
        console.log('[db] public.users columns:', cols.rows[0].c);
        for (const { table_name: t } of stray.rows) {
          const a = await pool.query(`SELECT COUNT(*)::int AS n FROM public.${t}`);
          const b = await pool.query(`SELECT to_regclass('${schema}.${t}') IS NOT NULL AS e`);
          const c = b.rows[0].e ? (await pool.query(`SELECT COUNT(*)::int AS n FROM ${schema}.${t}`)).rows[0].n : '-';
          console.log(`[db] rows ${t}: public=${a.rows[0].n} ${schema}=${c}`);
        }
        const others = await pool.query("SELECT string_agg(table_name, ', ') AS t FROM information_schema.tables WHERE table_schema='public'");
        console.log('[db] all public tables:', others.rows[0].t);
      }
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
