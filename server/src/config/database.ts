// Uses Node.js built-in SQLite (stable since Node 24 — zero native compilation)
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';
import { env } from './env';
import { logger } from '../utils/logger';

let db: DatabaseSync;

export function getDb(): DatabaseSync {
  if (!db) throw new Error('Database not initialised — call initDb() first');
  return db;
}

export function initDb(): void {
  const dbPath = path.resolve(env.sqlitePath);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");

  createSchema();
  logger.info(`SQLite initialised at ${dbPath}`);
}

function createSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id          TEXT PRIMARY KEY,
      job_title   TEXT,
      company     TEXT,
      resume_id   TEXT,
      jd_id       TEXT,
      started_at  TEXT DEFAULT (datetime('now')),
      ended_at    TEXT,
      notes       TEXT
    );

    CREATE TABLE IF NOT EXISTS transcripts (
      id            TEXT PRIMARY KEY,
      session_id    TEXT,
      speaker       TEXT DEFAULT 'unknown',
      text          TEXT NOT NULL,
      timestamp     TEXT DEFAULT (datetime('now')),
      is_question   INTEGER DEFAULT 0,
      question_type TEXT
    );

    CREATE TABLE IF NOT EXISTS answers (
      id             TEXT PRIMARY KEY,
      session_id     TEXT,
      transcript_id  TEXT,
      question_text  TEXT,
      answer_text    TEXT,
      answer_format  TEXT DEFAULT 'direct',
      model_used     TEXT,
      latency_ms     INTEGER,
      created_at     TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS resumes (
      id          TEXT PRIMARY KEY,
      filename    TEXT NOT NULL,
      raw_text    TEXT,
      indexed_at  TEXT DEFAULT (datetime('now')),
      is_active   INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS job_descriptions (
      id          TEXT PRIMARY KEY,
      company     TEXT,
      role        TEXT,
      raw_text    TEXT,
      indexed_at  TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT
    );
  `);
}
