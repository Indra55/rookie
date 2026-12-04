import "server-only";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * Who opened the match menu, by the name they typed. One SQLite file on the server's disk
 * (ROOKIE_DB_PATH, default .data/rookie.db). One row per browser: the id is made in the browser
 * and kept in localStorage, so a returning visitor bumps `visits` instead of adding a row.
 */
export interface Visitor {
  id: string;
  name: string;
  first_seen: string;
  last_seen: string;
  visits: number;
  user_agent: string;
}

let db: DatabaseSync | null = null;

function open(): DatabaseSync {
  if (db) return db;
  const path = process.env.ROOKIE_DB_PATH || join(process.cwd(), ".data", "rookie.db");
  mkdirSync(dirname(path), { recursive: true });
  db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS visitors (
      id         TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      first_seen TEXT NOT NULL,
      last_seen  TEXT NOT NULL,
      visits     INTEGER NOT NULL DEFAULT 1,
      user_agent TEXT NOT NULL DEFAULT ''
    );
  `);
  return db;
}

/** Add a visitor, or for one we know: update the name and count another visit. */
export function recordVisit(id: string, name: string, userAgent: string) {
  const now = new Date().toISOString();
  open()
    .prepare(`
      INSERT INTO visitors (id, name, first_seen, last_seen, visits, user_agent) VALUES (?, ?, ?, ?, 1, ?)
      ON CONFLICT(id) DO UPDATE SET name = excluded.name, last_seen = excluded.last_seen,
        visits = visits + 1, user_agent = excluded.user_agent
    `)
    .run(id, name, now, now, userAgent.slice(0, 300));
}

/** Most recent first. */
export function listVisitors(): Visitor[] {
  return open().prepare("SELECT * FROM visitors ORDER BY last_seen DESC").all() as unknown as Visitor[];
}
