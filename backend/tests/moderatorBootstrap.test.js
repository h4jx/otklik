import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import bcrypt from 'bcryptjs';
import { ensureModerator } from '../services/moderatorBootstrap.js';

test('Moderator bootstrap is optional, repeatable and cannot elevate an existing account', async () => {
  const db = await open({ filename: ':memory:', driver: sqlite3.Database });
  try {
    await db.exec(await readFile(new URL('../config/schema.sql', import.meta.url), 'utf8'));
    assert.equal(await ensureModerator(db, {}), 'disabled');
    await assert.rejects(ensureModerator(db, { MODERATOR_EMAIL: 'mod@example.test' }), /Set MODERATOR_EMAIL/);
    const env = { MODERATOR_EMAIL: ' Mod@example.test ', MODERATOR_PASSWORD: 'TestModeratorPass123!' };
    assert.equal(await ensureModerator(db, env), 'ready');
    const user = await db.get('SELECT * FROM users');
    assert.equal(user.email, 'mod@example.test');
    assert.equal(user.role, 'moderator');
    assert.ok(await bcrypt.compare(env.MODERATOR_PASSWORD, user.password_hash));
    await ensureModerator(db, { ...env, MODERATOR_PASSWORD: 'DifferentPassword123!' });
    assert.equal((await db.get('SELECT COUNT(*) AS n FROM users')).n, 1);
    assert.equal((await db.get('SELECT password_hash FROM users')).password_hash, user.password_hash);
    await db.run('UPDATE users SET role = ?', ['user']);
    await assert.rejects(ensureModerator(db, env), /non-moderator/);
    assert.equal((await db.get('SELECT role FROM users')).role, 'user');
    await assert.rejects(ensureModerator(db, { ...env, MODERATOR_PASSWORD: 'я'.repeat(40) }), /Set MODERATOR_EMAIL/);
  } finally {
    await db.close();
  }
});
