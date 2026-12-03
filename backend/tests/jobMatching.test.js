import { test } from 'node:test';
import assert from 'node:assert/strict';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import { DEFAULT_PREFERENCES, normalizePreferences, coordinates, distanceKm, matchJob, rankJobs } from '../../shared/jobMatching.mjs';
import { migrateJobMatching } from '../config/jobMatchingMigration.js';

const preferences = (patch = {}) => ({ ...structuredClone(DEFAULT_PREFERENCES), latitude: '0', longitude: '0', ...patch });
const job = (patch = {}) => ({
  id: 1, created_at: 10, salary_min: 100000, latitude: 0, longitude: 0,
  schedule: 'five_two', work_format: 'onsite', benefits: ['official', 'paid_leave'], ...patch,
});

test('Changing priorities reverses salary/location trade-offs', () => {
  const highSalary = job({ id: 1, salary_min: 100000, longitude: 0.09 });
  const nearby = job({ id: 2, salary_min: 60000 });
  const salaryFirst = preferences({ weights: { salary: 90, distance: 10, schedule: 0, conditions: 0 } });
  const nearbyFirst = preferences({ weights: { salary: 10, distance: 90, schedule: 0, conditions: 0 } });
  assert.deepEqual(rankJobs([nearby, highSalary], salaryFirst).map((j) => j.id), [1, 2]);
  assert.deepEqual(rankJobs([highSalary, nearby], nearbyFirst).map((j) => j.id), [2, 1]);
  assert.equal(nearby.salary_min, 60000);
  assert.equal(nearby.match, undefined);
});

test('Each criterion contributes independently and explanations sum to the score', () => {
  const result = matchJob(job({ salary_min: 50000, schedule: 'shifts', benefits: ['official'] }), preferences({
    weights: { salary: 40, distance: 20, schedule: 20, conditions: 20 },
  }));
  assert.equal(result.score, 50);
  assert.deepEqual(result.breakdown.map((item) => item.contribution), [20, 20, 0, 10]);
  assert.equal(result.coverage, 100);
  assert.equal(matchJob(job({ salary_min: 10000000 }), preferences()).score, 100);
});

test('Unknown fields never boost a sparse vacancy; zero is a valid coordinate', () => {
  const unknown = job({ salary_min: 0, latitude: null, longitude: null, schedule: 'unspecified', benefits: [] });
  const result = matchJob(unknown, preferences());
  assert.equal(result.score, 0);
  assert.equal(result.coverage, 0);
  assert.ok(result.breakdown.every((item) => item.score === null));
  assert.equal(matchJob(job(), preferences()).score, 100);
  assert.deepEqual(coordinates('0', '0'), { latitude: 0, longitude: 0 });
  assert.equal(coordinates('', ''), null);
  assert.equal(coordinates([], 0), null);
  assert.equal(coordinates(' ', 0), null);
  assert.equal(coordinates(91, 0), null);
  assert.equal(coordinates(0, 181), null);
});

test('Distance is geographic, bounded, and remote work needs no workplace coordinates', () => {
  assert.equal(distanceKm({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 0 }), 0);
  assert.ok(Math.abs(distanceKm({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 }) - 111.195) < 0.01);
  const p = preferences({ maxDistanceKm: '5', weights: { salary: 0, distance: 100, schedule: 0, conditions: 0 } });
  assert.equal(matchJob(job({ longitude: 1 }), p).score, 4.5);
  assert.equal(matchJob(job({ work_format: 'remote', latitude: null, longitude: null }), p).score, 100);
  assert.equal(matchJob(job({ latitude: null }), p).score, 0);
  assert.equal(matchJob(job(), { ...p, latitude: '', longitude: '' }).score, null);
});

test('A 5 km reference awards full distance points through 5 km and still distinguishes jobs farther away', () => {
  const p = preferences({ maxDistanceKm: '5', weights: { salary: 0, distance: 100, schedule: 0, conditions: 0 } });
  const kmPerDegree = distanceKm({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 });
  const atReference = job({ longitude: 5 / kmPerDegree });
  const near = job({ id: 1, longitude: 12.3 / kmPerDegree });
  const far = job({ id: 2, longitude: 1026.1 / kmPerDegree });
  assert.equal(matchJob(atReference, p).score, 100);
  assert.equal(matchJob(job({ longitude: 5.1 / kmPerDegree }), p).score, 98);
  assert.equal(matchJob(near, p).score, 40.7);
  assert.equal(matchJob(far, p).score, 0.5);
  assert.deepEqual(rankJobs([far, near], p).map((j) => j.id), [1, 2]);

  const barista = job({ longitude: 0.9 / kmPerDegree, salary_min: 62000, schedule: 'shifts', benefits: ['official', 'training', 'meals'] });
  const result = matchJob(barista, preferences({ targetSalary: '60000', schedule: 'shifts' }));
  const distance = result.breakdown.find(({ key }) => key === 'distance');
  assert.equal(distance.contribution, 30);
  assert.equal(result.score, 95);
});

test('Missing workplaces are always last and text-only locations depend on whether distance is active', () => {
  const located = job({ id: 1, salary_min: 50000, created_at: 20, schedule: 'shifts', benefits: [] });
  const remote = job({ id: 2, work_format: 'remote', location_label: 'Казань', latitude: null, longitude: null, salary_min: 60000 });
  const city = job({ id: 3, location_label: 'Самара', latitude: null, longitude: null, salary_min: 90000, created_at: 30 });
  const missing = job({ id: 4, work_format: 'remote', location_label: ' ', latitude: 0, longitude: null, created_at: 40 });
  const jobs = [missing, city, remote, located];
  const ids = (p, order) => rankJobs(jobs, p, order).map((j) => j.id);
  const p = preferences();
  assert.deepEqual(ids(p, 'personal'), [2, 1, 3, 4]);
  assert.deepEqual(ids(p, 'newest'), [1, 2, 3, 4]);
  for (const inactive of [
    { ...p, latitude: '', longitude: '' },
    { ...p, weights: { ...p.weights, distance: 0 } },
  ]) {
    assert.deepEqual(ids(inactive, 'personal'), [3, 2, 1, 4]);
    assert.deepEqual(ids(inactive, 'newest'), [3, 1, 2, 4]);
  }
});

test('Disabled criteria, zero weights and newest sorting are deterministic', () => {
  const p = preferences({ targetSalary: '', latitude: '', longitude: '', schedule: 'any', benefits: [] });
  assert.equal(matchJob(job(), p).score, null);
  assert.deepEqual(rankJobs([job({ id: 1 }), job({ id: 2, created_at: 20 })], p).map((j) => j.id), [2, 1]);
  const zero = preferences({ weights: { salary: 0, distance: 0, schedule: 0, conditions: 0 } });
  assert.equal(matchJob(job(), zero).score, null);
  assert.deepEqual(matchJob(job(), zero).breakdown, []);
  const jobs = [job({ id: 1, created_at: 20, salary_min: 1 }), job({ id: 2, created_at: 10 })];
  assert.equal(rankJobs(jobs, preferences())[0].id, 2);
  assert.equal(rankJobs(jobs, preferences(), 'newest')[0].id, 1);
  assert.equal(rankJobs([job({ id: 1 }), job({ id: 2 })], preferences())[0].id, 2);
});

test('Stored preferences are validated and normalized without changing defaults', () => {
  const p = normalizePreferences({ weights: { salary: -1, distance: 500, schedule: 0 }, benefits: ['official', 'bad', 'official'], latitude: 900, schedule: 'invalid' });
  assert.equal(p.weights.salary, 40);
  assert.equal(p.weights.distance, 30);
  assert.equal(p.weights.schedule, 0);
  assert.equal(p.latitude, '');
  assert.equal(p.schedule, 'five_two');
  assert.deepEqual(p.benefits, ['official']);
  assert.equal(normalizePreferences(null).targetSalary, '100000');
  assert.equal(normalizePreferences({ targetSalary: -5 }).targetSalary, '');
  assert.equal(normalizePreferences({ maxDistanceKm: 0 }).maxDistanceKm, '');
  assert.deepEqual(DEFAULT_PREFERENCES.benefits, ['official', 'paid_leave']);
});

test('Legacy database migrates twice without losing vacancies or supplied fields', async () => {
  const db = await open({ filename: ':memory:', driver: sqlite3.Database });
  try {
    await db.exec("CREATE TABLE jobs (id INTEGER PRIMARY KEY, title TEXT NOT NULL); INSERT INTO jobs VALUES (1, 'Existing vacancy')");
    await migrateJobMatching(db);
    const original = await db.get('SELECT * FROM jobs WHERE id = 1');
    assert.equal(original.title, 'Existing vacancy');
    assert.equal(original.schedule, 'unspecified');
    assert.equal(original.latitude, null);
    assert.equal(original.benefits, '[]');
    await db.run("UPDATE jobs SET schedule = 'flexible', latitude = 0, longitude = 0 WHERE id = 1");
    await migrateJobMatching(db);
    const migrated = await db.get('SELECT * FROM jobs WHERE id = 1');
    assert.equal(migrated.schedule, 'flexible');
    assert.equal(migrated.latitude, 0);
    await assert.rejects(db.run('UPDATE jobs SET latitude = 100 WHERE id = 1'));
    await assert.rejects(db.run("UPDATE jobs SET schedule = 'invented' WHERE id = 1"));
  } finally { await db.close(); }
});
