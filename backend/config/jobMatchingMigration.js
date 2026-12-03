// Additive migration: preserve old vacancies without inventing missing data.
const columns = {
  location_label: "TEXT NOT NULL DEFAULT ''",
  latitude: 'REAL CHECK(latitude BETWEEN -90 AND 90)',
  longitude: 'REAL CHECK(longitude BETWEEN -180 AND 180)',
  schedule: "TEXT NOT NULL DEFAULT 'unspecified' CHECK(schedule IN ('unspecified', 'five_two', 'shifts', 'flexible', 'part_time'))",
  work_format: "TEXT NOT NULL DEFAULT 'unspecified' CHECK(work_format IN ('unspecified', 'onsite', 'hybrid', 'remote'))",
  benefits: "TEXT NOT NULL DEFAULT '[]'",
};
export async function migrateJobMatching(db) {
  await db.exec('BEGIN IMMEDIATE');
  try {
    const existing = new Set((await db.all('PRAGMA table_info(jobs)')).map((column) => column.name));
    for (const [name, definition] of Object.entries(columns)) {
      if (!existing.has(name)) await db.exec('ALTER TABLE jobs ADD COLUMN ' + name + ' ' + definition);
    }
    await db.exec('COMMIT');
  } catch (error) {
    await db.exec('ROLLBACK');
    throw error;
  }
}
