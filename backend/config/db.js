import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { config } from './env.js';
import { migrateJobMatching } from './jobMatchingMigration.js';

let db;

async function connect() {
  const connection = await open({ filename: config.databaseFile, driver: sqlite3.Database });
  await connection.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  return connection;
}

export async function initDb() {
  await mkdir(path.dirname(config.databaseFile), { recursive: true });
  db = await connect();
  await db.exec('PRAGMA journal_mode = WAL;');
  await db.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  await migrateJobMatching(db);
  return db;
}

export function getDb() {
  if (!db) throw new Error('Database is not initialized');
  return db;
}

// Отдельное подключение не даёт запросам случайно разделить одну транзакцию.
export async function transaction(callback) {
  const connection = await connect();
  try {
    await connection.exec('BEGIN IMMEDIATE');
    const result = await callback(connection);
    await connection.exec('COMMIT');
    return result;
  } catch (error) {
    await connection.exec('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await connection.close();
  }
}
