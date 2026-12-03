PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 100),
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('user', 'employer', 'moderator')),
  feedback_score INTEGER NOT NULL DEFAULT 100 CHECK(feedback_score BETWEEN 0 AND 100),
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS resumes (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  headline TEXT NOT NULL,
  skills TEXT NOT NULL,
  cases_text TEXT NOT NULL DEFAULT '',
  experience TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  incognito INTEGER NOT NULL DEFAULT 1 CHECK(incognito IN (0, 1)),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY,
  employer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 3 AND 120),
  description TEXT NOT NULL,
  salary_min INTEGER NOT NULL DEFAULT 0 CHECK(salary_min >= 0),
  location_label TEXT NOT NULL DEFAULT '',
  latitude REAL CHECK(latitude BETWEEN -90 AND 90),
  longitude REAL CHECK(longitude BETWEEN -180 AND 180),
  schedule TEXT NOT NULL DEFAULT 'unspecified' CHECK(schedule IN ('unspecified', 'five_two', 'shifts', 'flexible', 'part_time')),
  work_format TEXT NOT NULL DEFAULT 'unspecified' CHECK(work_format IN ('unspecified', 'onsite', 'hybrid', 'remote')),
  benefits TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'published', 'rejected', 'blocked')),
  hidden_until INTEGER,
  moderation_note TEXT NOT NULL DEFAULT '',
  moderated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY,
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE RESTRICT,
  applicant_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  resume_id INTEGER NOT NULL REFERENCES resumes(id) ON DELETE RESTRICT,
  cover_letter TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'rejected')),
  opened_at INTEGER,
  feedback_deadline INTEGER,
  decided_at INTEGER,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  UNIQUE(job_id, applicant_id),
  CHECK((opened_at IS NULL AND feedback_deadline IS NULL) OR
        (opened_at IS NOT NULL AND feedback_deadline = opened_at + 259200)),
  CHECK((status = 'pending' AND decided_at IS NULL) OR
        (status IN ('accepted', 'rejected') AND decided_at IS NOT NULL))
);

-- Раскрытие разрешает только кандидат. Один запрос на отклик.
CREATE TABLE IF NOT EXISTS contact_requests (
  id INTEGER PRIMARY KEY,
  application_id INTEGER NOT NULL UNIQUE REFERENCES applications(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  decided_at INTEGER,
  CHECK((status = 'pending' AND decided_at IS NULL) OR
        (status IN ('approved', 'rejected') AND decided_at IS NOT NULL))
);

-- UNIQUE исключает повторный штраф за тот же просроченный отклик.
CREATE TABLE IF NOT EXISTS feedback_penalties (
  id INTEGER PRIMARY KEY,
  application_id INTEGER NOT NULL UNIQUE REFERENCES applications(id) ON DELETE RESTRICT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status, hidden_until);
CREATE INDEX IF NOT EXISTS idx_jobs_employer ON jobs(employer_id);
CREATE INDEX IF NOT EXISTS idx_applications_applicant ON applications(applicant_id);
CREATE INDEX IF NOT EXISTS idx_applications_deadline ON applications(feedback_deadline) WHERE status = 'pending';
