import { createClient, type Client } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";

const globalForDb = globalThis as unknown as {
  __tripsplitDb?: Client;
  __tripsplitSchemaReady?: Promise<void>;
};

function createDbClient(): Client {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (tursoUrl) {
    return createClient({
      url: tursoUrl,
      authToken: process.env.TURSO_AUTH_TOKEN?.trim(),
    });
  }

  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, "tripsplit.db");
  return createClient({
    url: `file:${dbPath}`,
  });
}

export function getDb(): Client {
  if (!globalForDb.__tripsplitDb) {
    globalForDb.__tripsplitDb = createDbClient();
  }
  return globalForDb.__tripsplitDb;
}

export async function ensureDbReady(): Promise<Client> {
  const db = getDb();
  if (!globalForDb.__tripsplitSchemaReady) {
    globalForDb.__tripsplitSchemaReady = initSchema(db).catch((err) => {
      globalForDb.__tripsplitSchemaReady = undefined;
      throw err;
    });
  }
  await globalForDb.__tripsplitSchemaReady;
  return db;
}

async function initSchema(db: Client): Promise<void> {
  const statements = [
    `PRAGMA foreign_keys = ON;`,
    `CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      base_currency TEXT NOT NULL DEFAULT 'INR',
      join_code TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'open',
      is_demo INTEGER NOT NULL DEFAULT 0,
      planned_budget_minor INTEGER,
      closed_at TEXT,
      settlement_snapshot TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );`,
    `CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      session_token TEXT NOT NULL,
      display_name TEXT NOT NULL,
      upi_id TEXT,
      role TEXT NOT NULL DEFAULT 'member',
      joined_at TEXT NOT NULL,
      joined_on TEXT NOT NULL,
      left_on TEXT,
      version INTEGER NOT NULL DEFAULT 1
    );`,
    `CREATE INDEX IF NOT EXISTS idx_members_trip ON members(trip_id);`,
    `CREATE INDEX IF NOT EXISTS idx_members_session ON members(trip_id, session_token);`,
    `CREATE TABLE IF NOT EXISTS stops (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      position TEXT NOT NULL,
      name TEXT NOT NULL,
      lat REAL,
      lng REAL,
      arrive_at TEXT,
      depart_at TEXT,
      stay_minutes INTEGER,
      notes TEXT,
      mode_to_next TEXT NOT NULL DEFAULT 'car',
      ai_guide_json TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );`,
    `CREATE INDEX IF NOT EXISTS idx_stops_trip_pos ON stops(trip_id, position, id);`,
    `CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
      category TEXT NOT NULL,
      spent_on TEXT NOT NULL,
      paid_by TEXT NOT NULL REFERENCES members(id),
      split_type TEXT NOT NULL,
      split_meta_json TEXT,
      is_fixed INTEGER NOT NULL DEFAULT 0,
      fx_rate REAL NOT NULL DEFAULT 1,
      orig_currency TEXT,
      orig_amount_minor INTEGER,
      version INTEGER NOT NULL DEFAULT 1,
      deleted_at TEXT,
      created_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );`,
    `CREATE INDEX IF NOT EXISTS idx_expenses_trip ON expenses(trip_id, spent_on);`,
    `CREATE TABLE IF NOT EXISTS expense_shares (
      expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
      member_id TEXT NOT NULL REFERENCES members(id),
      share_minor INTEGER NOT NULL,
      forced INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (expense_id, member_id)
    );`,
    `CREATE TABLE IF NOT EXISTS settlement_payments (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      from_member_id TEXT NOT NULL,
      to_member_id TEXT NOT NULL,
      amount_minor INTEGER NOT NULL,
      is_paid INTEGER NOT NULL DEFAULT 0,
      paid_at TEXT
    );`,
    `CREATE TABLE IF NOT EXISTS activity_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      actor_member_id TEXT,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      summary TEXT NOT NULL,
      payload_json TEXT,
      created_at TEXT NOT NULL
    );`,
    `CREATE INDEX IF NOT EXISTS idx_activity_trip ON activity_log(trip_id, id DESC);`,
  ];

  for (const sql of statements) {
    await db.execute(sql);
  }
}
