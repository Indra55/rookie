import "server-only";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Who opened the match menu, by the name they typed plus standard browser & request metadata.
 * One SQLite file on the server's disk (ROOKIE_DB_PATH, default .data/rookie.db).
 * One row per browser in `visitors` (returning visits bump `visits`), plus a timestamped log in `visit_events`.
 */
export interface Visitor {
  id: string;
  name: string;
  first_seen: string;
  last_seen: string;
  visits: number;
  user_agent: string;
  ip: string;
  country: string;
  city: string;
  timezone: string;
  language: string;
  screen: string;
  viewport: string;
  platform: string;
  cores: number;
  memory_gb: number;
  touch: number;
  referrer: string;
  last_path: string;
}

export interface VisitMeta {
  userAgent?: string;
  ip?: string;
  country?: string;
  city?: string;
  timezone?: string;
  language?: string;
  screen?: string;
  viewport?: string;
  platform?: string;
  cores?: number;
  memoryGb?: number;
  touch?: boolean;
  referrer?: string;
  path?: string;
}

export interface DailyCount {
  day: string; // YYYY-MM-DD in IST
  visits: number;
  unique: number;
}

let db: DatabaseSync | null = null;

const EXTRA_COLUMNS: [string, string][] = [
  ["ip", "TEXT NOT NULL DEFAULT ''"],
  ["country", "TEXT NOT NULL DEFAULT ''"],
  ["city", "TEXT NOT NULL DEFAULT ''"],
  ["timezone", "TEXT NOT NULL DEFAULT ''"],
  ["language", "TEXT NOT NULL DEFAULT ''"],
  ["screen", "TEXT NOT NULL DEFAULT ''"],
  ["viewport", "TEXT NOT NULL DEFAULT ''"],
  ["platform", "TEXT NOT NULL DEFAULT ''"],
  ["cores", "INTEGER NOT NULL DEFAULT 0"],
  ["memory_gb", "REAL NOT NULL DEFAULT 0"],
  ["touch", "INTEGER NOT NULL DEFAULT 0"],
  ["referrer", "TEXT NOT NULL DEFAULT ''"],
  ["last_path", "TEXT NOT NULL DEFAULT ''"],
];

function open(): DatabaseSync {
  if (db) return db;
  const path = process.env.ROOKIE_DB_PATH || (process.env.VERCEL ? "/tmp/rookie.db" : join(process.cwd(), ".data", "rookie.db"));
  mkdirSync(dirname(path), { recursive: true });
  const conn = new DatabaseSync(path);
  conn.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS visitors (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      first_seen TEXT NOT NULL,
      last_seen  TEXT NOT NULL,
      visits     INTEGER NOT NULL DEFAULT 1,
      user_agent TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS visit_events (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      visitor_id TEXT NOT NULL,
      name       TEXT NOT NULL,
      seen_at    TEXT NOT NULL,
      path       TEXT NOT NULL DEFAULT '',
      referrer   TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_visit_events_seen_at ON visit_events(seen_at);
  `);

  const existing = new Set(
    (conn.prepare("PRAGMA table_info(visitors)").all() as { name: string }[]).map((c) => c.name),
  );
  for (const [col, def] of EXTRA_COLUMNS) {
    if (!existing.has(col)) {
      conn.exec(`ALTER TABLE visitors ADD COLUMN ${col} ${def}`);
    }
  }
  db = conn;
  return db;
}

const clean = (s: string | undefined, max: number) => (s ?? "").trim().slice(0, max);

/** Add a visitor, or for one we know: update name/metadata and count another visit. */
export function recordVisit(id: string, name: string, metaOrUa: string | VisitMeta) {
  const meta: VisitMeta = typeof metaOrUa === "string" ? { userAgent: metaOrUa } : metaOrUa;
  const now = new Date().toISOString();
  const ua = clean(meta.userAgent, 300);
  const ip = clean(meta.ip, 64);
  const country = clean(meta.country, 8);
  const city = clean(meta.city, 80);
  const timezone = clean(meta.timezone, 64);
  const language = clean(meta.language, 32);
  const screen = clean(meta.screen, 24);
  const viewport = clean(meta.viewport, 24);
  const platform = clean(meta.platform, 48);
  const cores = Number.isFinite(meta.cores) ? Math.max(0, Math.min(256, Math.round(meta.cores!))) : 0;
  const memoryGb = Number.isFinite(meta.memoryGb) ? Math.max(0, Math.min(1024, meta.memoryGb!)) : 0;
  const touch = meta.touch ? 1 : 0;
  const referrer = clean(meta.referrer, 300);
  const path = clean(meta.path, 120);

  const conn = open();
  conn
    .prepare(`
      INSERT INTO visitors (
        id, name, first_seen, last_seen, visits, user_agent,
        ip, country, city, timezone, language, screen, viewport, platform, cores, memory_gb, touch, referrer, last_path
      ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        last_seen = excluded.last_seen,
        visits = visits + 1,
        user_agent = CASE WHEN excluded.user_agent != '' THEN excluded.user_agent ELSE visitors.user_agent END,
        ip = CASE WHEN excluded.ip != '' THEN excluded.ip ELSE visitors.ip END,
        country = CASE WHEN excluded.country != '' THEN excluded.country ELSE visitors.country END,
        city = CASE WHEN excluded.city != '' THEN excluded.city ELSE visitors.city END,
        timezone = CASE WHEN excluded.timezone != '' THEN excluded.timezone ELSE visitors.timezone END,
        language = CASE WHEN excluded.language != '' THEN excluded.language ELSE visitors.language END,
        screen = CASE WHEN excluded.screen != '' THEN excluded.screen ELSE visitors.screen END,
        viewport = CASE WHEN excluded.viewport != '' THEN excluded.viewport ELSE visitors.viewport END,
        platform = CASE WHEN excluded.platform != '' THEN excluded.platform ELSE visitors.platform END,
        cores = CASE WHEN excluded.cores > 0 THEN excluded.cores ELSE visitors.cores END,
        memory_gb = CASE WHEN excluded.memory_gb > 0 THEN excluded.memory_gb ELSE visitors.memory_gb END,
        touch = excluded.touch,
        referrer = CASE WHEN excluded.referrer != '' THEN excluded.referrer ELSE visitors.referrer END,
        last_path = CASE WHEN excluded.last_path != '' THEN excluded.last_path ELSE visitors.last_path END
    `)
    .run(id, name, now, now, ua, ip, country, city, timezone, language, screen, viewport, platform, cores, memoryGb, touch, referrer, path);

  conn
    .prepare("INSERT INTO visit_events (visitor_id, name, seen_at, path, referrer) VALUES (?, ?, ?, ?, ?)")
    .run(id, name, now, path, referrer);
}

/** Most recent first. Spread into plain objects so React RSC can serialize node:sqlite's null-prototype rows. */
export function listVisitors(): Visitor[] {
  const rows = open().prepare("SELECT * FROM visitors ORDER BY last_seen DESC LIMIT 1000").all() as unknown as Visitor[];
  return rows.map((r) => ({ ...r }));
}

const istDay = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** Daily visit counts over the last `days` days (IST), merging visit_events with any legacy rows. */
export function dailyVisitStats(days = 14): DailyCount[] {
  const conn = open();
  const buckets = new Map<string, { visits: number; ids: Set<string> }>();
  const now = new Date();
  const order: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = istDay(new Date(now.getTime() - i * 86_400_000));
    order.push(day);
    buckets.set(day, { visits: 0, ids: new Set() });
  }

  const cutoff = new Date(now.getTime() - (days + 1) * 86_400_000).toISOString();
  const events = conn
    .prepare("SELECT visitor_id, seen_at FROM visit_events WHERE seen_at >= ?")
    .all(cutoff) as { visitor_id: string; seen_at: string }[];

  if (events.length > 0) {
    for (const e of events) {
      const b = buckets.get(istDay(new Date(e.seen_at)));
      if (b) {
        b.visits += 1;
        b.ids.add(e.visitor_id);
      }
    }
  } else {
    // Fallback for visits recorded before visit_events existed
    const legacy = conn
      .prepare("SELECT id, last_seen, visits FROM visitors WHERE last_seen >= ?")
      .all(cutoff) as { id: string; last_seen: string; visits: number }[];
    for (const r of legacy) {
      const b = buckets.get(istDay(new Date(r.last_seen)));
      if (b) {
        b.visits += r.visits;
        b.ids.add(r.id);
      }
    }
  }

  return order.map((day) => {
    const b = buckets.get(day)!;
    return { day, visits: b.visits, unique: b.ids.size };
  });
}
