import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { Pool } from 'pg'
import { seedDatabase } from './seed.server'

export type Row = Record<string, unknown>

export type Db = {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>
  one<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T | null>
  exec(sql: string): Promise<void>
}

type Driver = {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>
  exec(sql: string): Promise<unknown>
  close?: () => Promise<void>
  kind: 'local-postgres' | 'remote-postgres'
}

const globalStore = globalThis as unknown as {
  __mpDbPromise?: Promise<Db>
  __mpDbDriver?: Driver
  __mpDbKind?: Driver['kind']
}

const BILLING_AND_TUTOR_SCHEMA = `
ALTER TABLE payments ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'programme';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS period_index integer;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS due_date date;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS charge_ref text;
CREATE INDEX IF NOT EXISTS payments_kind_idx ON payments(user_id, kind);

CREATE TABLE IF NOT EXISTS renewal_reminders (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payment_id text NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  period_index integer NOT NULL,
  due_date date NOT NULL,
  amount_cents integer NOT NULL,
  email_status text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (payment_id, period_index)
);

CREATE TABLE IF NOT EXISTS tutor_threads (
  id text PRIMARY KEY,
  student_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  student_last_read_at timestamptz,
  tutor_last_read_at timestamptz,
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE tutor_threads ADD COLUMN IF NOT EXISTS tutor_id text REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS tutor_threads_tutor_idx ON tutor_threads(tutor_id);

CREATE TABLE IF NOT EXISTS tutor_messages (
  id text PRIMARY KEY,
  thread_id text NOT NULL REFERENCES tutor_threads(id) ON DELETE CASCADE,
  sender_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('student', 'tutor')),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tutor_messages_thread_idx ON tutor_messages(thread_id, created_at);

CREATE TABLE IF NOT EXISTS tutor_presence (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS last_minute_help_requests (
  id text PRIMARY KEY,
  student_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  thread_id text NOT NULL REFERENCES tutor_threads(id) ON DELETE CASCADE,
  payment_id text REFERENCES payments(id) ON DELETE SET NULL,
  assignment_title text NOT NULL,
  due_at timestamptz NOT NULL,
  note text,
  fee_cents integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS last_minute_help_student_idx ON last_minute_help_requests(student_id, created_at);

ALTER TABLE applications ADD COLUMN IF NOT EXISTS reference_code text;
CREATE UNIQUE INDEX IF NOT EXISTS applications_reference_code_idx ON applications(reference_code);

CREATE TABLE IF NOT EXISTS tutor_resources (
  id text PRIMARY KEY,
  subject text NOT NULL,
  grade integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('question_paper', 'notes', 'solution')),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  file_path text,
  file_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE tutor_resources ENABLE ROW LEVEL SECURITY;
`

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE,
  username text,
  avatar_url text,
  avatar_path text,
  password_hash text,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  grade integer NOT NULL CHECK (grade IN (10, 11, 12)),
  date_of_birth date NOT NULL,
  email_verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_path text;
UPDATE users
SET username = lower(regexp_replace(split_part(email, '@', 1), '[^a-zA-Z0-9_]', '', 'g'))
WHERE username IS NULL
  AND length(regexp_replace(split_part(email, '@', 1), '[^a-zA-Z0-9_]', '', 'g')) >= 3
  AND NOT EXISTS (
    SELECT 1 FROM users other
    WHERE other.id <> users.id
      AND lower(other.username) = lower(regexp_replace(split_part(users.email, '@', 1), '[^a-zA-Z0-9_]', '', 'g'))
  );
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (lower(username)) WHERE username IS NOT NULL;

CREATE TABLE IF NOT EXISTS oauth_accounts (
  provider text NOT NULL,
  provider_account_id text NOT NULL,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, provider_account_id)
);
CREATE INDEX IF NOT EXISTS oauth_accounts_user_idx ON oauth_accounts(user_id);

CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS auth_tokens (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('verify_email', 'reset_password')),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS questions (
  id text PRIMARY KEY,
  subject text NOT NULL,
  grade integer NOT NULL,
  topic text NOT NULL,
  prompt text NOT NULL,
  options jsonb NOT NULL,
  correct_index integer NOT NULL,
  explanation text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS questions_pool_idx ON questions(subject, grade, topic) WHERE active;

CREATE TABLE IF NOT EXISTS entrance_choices (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  subjects jsonb NOT NULL,
  chosen_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS attempts (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('entrance', 'quiz')),
  topic text,
  grade integer NOT NULL,
  question_ids jsonb NOT NULL,
  option_orders jsonb NOT NULL DEFAULT '[]'::jsonb,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  submitted_at timestamptz,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'expired')),
  score integer,
  max_score integer NOT NULL DEFAULT 20,
  attempt_number integer NOT NULL,
  feedback jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attempts_user_idx ON attempts(user_id, subject, kind);
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS option_orders jsonb NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS lessons (
  id text PRIMARY KEY,
  subject text NOT NULL,
  grade integer NOT NULL,
  topic text NOT NULL,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  summary text NOT NULL,
  content text NOT NULL,
  estimated_minutes integer NOT NULL DEFAULT 12,
  order_index integer NOT NULL DEFAULT 0,
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id text NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS assignment_progress (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id text NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  attempts integer NOT NULL DEFAULT 0,
  best_score integer NOT NULL DEFAULT 0,
  best_total integer NOT NULL DEFAULT 0,
  last_score integer NOT NULL DEFAULT 0,
  last_submitted_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE IF NOT EXISTS applications (
  id text PRIMARY KEY,
  user_id text NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'submitted', 'under_review', 'accepted', 'declined')),
  encrypted_data text,
  documents jsonb NOT NULL DEFAULT '[]'::jsonb,
  status_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS uploads (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id text REFERENCES applications(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('id', 'results', 'consent')),
  original_name text NOT NULL,
  mime text NOT NULL,
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
  content_encrypted text,
  storage_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS uploads_user_idx ON uploads(user_id);
CREATE INDEX IF NOT EXISTS uploads_application_idx ON uploads(application_id);

CREATE TABLE IF NOT EXISTS payments (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  application_id text NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  subjects jsonb NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL DEFAULT 'ZAR',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled')),
  provider text,
  provider_ref text,
  checkout_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  webhook_events jsonb NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS payments_user_idx ON payments(user_id);
CREATE INDEX IF NOT EXISTS payments_app_idx ON payments(application_id);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS manual_method text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_reference text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payer_note text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS review_note text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS reviewed_by text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

CREATE TABLE IF NOT EXISTS rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (key, window_start)
);

CREATE TABLE IF NOT EXISTS ai_usage (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  window_start timestamptz NOT NULL,
  count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, window_start)
);

CREATE TABLE IF NOT EXISTS email_log (
  id text PRIMARY KEY,
  user_id text REFERENCES users(id) ON DELETE SET NULL,
  kind text NOT NULL,
  recipient text NOT NULL,
  subject text NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
${BILLING_AND_TUTOR_SCHEMA}
`

const HOSTED_MIGRATIONS = `
ALTER TABLE users ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_path text;
CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (lower(username)) WHERE username IS NOT NULL;

ALTER TABLE payments ADD COLUMN IF NOT EXISTS manual_method text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_reference text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payer_note text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS review_note text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS reviewed_by text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

ALTER TABLE uploads ADD COLUMN IF NOT EXISTS storage_path text;
ALTER TABLE uploads ALTER COLUMN content_encrypted DROP NOT NULL;

ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;

CREATE TABLE IF NOT EXISTS oauth_accounts (
  provider text NOT NULL,
  provider_account_id text NOT NULL,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, provider_account_id)
);
CREATE INDEX IF NOT EXISTS oauth_accounts_user_idx ON oauth_accounts(user_id);

CREATE TABLE IF NOT EXISTS assignment_progress (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id text NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  attempts integer NOT NULL DEFAULT 0,
  best_score integer NOT NULL DEFAULT 0,
  best_total integer NOT NULL DEFAULT 0,
  last_score integer NOT NULL DEFAULT 0,
  last_submitted_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  PRIMARY KEY (user_id, lesson_id)
);
${BILLING_AND_TUTOR_SCHEMA}
`

function remoteDatabaseUrl(): string | null {
  const raw = process.env.POSTGRES_URL?.trim() || process.env.DATABASE_URL?.trim()
  return raw || null
}

function createPostgresPool(raw: string): Pool {
  let connectionString = raw
  let isLocal = /localhost|127\.0\.0\.1/.test(raw)
  try {
    const url = new URL(raw)
    // pg treats sslmode=require as verify-full, which rejects the Supabase pooler certificate chain.
    url.searchParams.delete('sslmode')
    connectionString = url.toString()
    isLocal = /^(localhost|127\.0\.0\.1)$/.test(url.hostname)
  } catch {
    isLocal = /localhost|127\.0\.0\.1/.test(raw)
  }
  return new Pool({
    connectionString,
    max: 3,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  })
}

async function createDriver(): Promise<Driver> {
  const databaseUrl = remoteDatabaseUrl()
  if (databaseUrl) {
    const pool = createPostgresPool(databaseUrl)
    return {
      kind: 'remote-postgres',
      query: (sql, params) => pool.query(sql, params),
      exec: (sql) => pool.query(sql),
      close: () => pool.end(),
    }
  }

  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new Error('POSTGRES_URL is required in production. Connect a Supabase database before deploying.')
  }

  const dataDir = process.env.PGLITE_DATA_DIR || path.join(process.cwd(), '.data', 'pg')
  mkdirSync(path.dirname(dataDir), { recursive: true })
  const pglite = new PGlite(dataDir)
  await pglite.waitReady
  return {
    kind: 'local-postgres',
    query: (sql, params) => pglite.query(sql, params),
    exec: (sql) => pglite.exec(sql),
    close: () => pglite.close(),
  }
}

function wrapDriver(driver: Driver): Db {
  return {
    async query<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
      const result = await driver.query(sql, params)
      return result.rows as T[]
    },
    async one<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
      const result = await driver.query(sql, params)
      return (result.rows[0] as T | undefined) ?? null
    },
    async exec(sql: string): Promise<void> {
      await driver.exec(sql)
    },
  }
}

export function getDatabaseKind(): Driver['kind'] {
  return globalStore.__mpDbKind ?? (remoteDatabaseUrl() ? 'remote-postgres' : 'local-postgres')
}

export async function getDb(): Promise<Db> {
  if (!globalStore.__mpDbPromise) {
    globalStore.__mpDbPromise = (async () => {
      const driver = await createDriver()
      globalStore.__mpDbDriver = driver
      globalStore.__mpDbKind = driver.kind
      const db = wrapDriver(driver)
      const isLocal = driver.kind === 'local-postgres'
      // The hosted database schema is applied through Supabase, so only the embedded local engine bootstraps itself.
      if (isLocal) {
        await db.exec(SCHEMA)
      } else {
        try {
          await db.exec(HOSTED_MIGRATIONS)
        } catch (error) {
          console.error('[db] Could not ensure hosted schema updates:', error instanceof Error ? error.message : error)
        }
      }
      await seedDatabase(db, { demoAccounts: isLocal && !process.env.VERCEL })
      return db
    })().catch((error) => {
      globalStore.__mpDbPromise = undefined
      throw error
    })
  }
  return globalStore.__mpDbPromise
}

export function isLocalDatabase(): boolean {
  return getDatabaseKind() === 'local-postgres'
}

export async function query<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDb()
  return db.query<T>(sql, params)
}

export async function queryOne<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
  const db = await getDb()
  return db.one<T>(sql, params)
}
