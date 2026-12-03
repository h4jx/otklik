import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import jwt from 'jsonwebtoken';

let db, server, base, transaction, enforceFeedbackDeadlines, tempDirectory;
let candidate, employer, outsider, moderator, applicationId, jobId;

async function request(url, { token, body, method = 'GET' } = {}) {
  const response = await fetch(`${base}/api${url}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, data: await response.json() };
}

async function register(name, role) {
  const result = await request('/auth/register', { method: 'POST', body: {
    name, role, email: `${name}@example.test`, password: 'StudyPassword123!',
  } });
  assert.equal(result.status, 201);
  assert.equal(result.data.user.password_hash, undefined);
  return result.data;
}

before(async () => {
  tempDirectory = await mkdtemp(path.join(os.tmpdir(), 'otklik-test-'));
  process.env.JWT_SECRET = 'test-only-secret-with-more-than-thirty-two-characters';
  process.env.DATABASE_FILE = path.join(tempDirectory, 'test.sqlite');
  process.env.NOMINATIM_SEARCH_URL = 'https://geocoder.example.test/search';
  process.env.NOMINATIM_USER_AGENT = 'OtklikTest/1.0';
  const database = await import('../config/db.js');
  db = await database.initDb();
  transaction = database.transaction;
  ({ enforceFeedbackDeadlines } = await import('../services/feedbackService.js'));
  const { createApp } = await import('../app.js');
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (db) await db.close();
  if (tempDirectory && path.dirname(tempDirectory) === os.tmpdir() && path.basename(tempDirectory).startsWith('otklik-test-')) {
    await rm(tempDirectory, { recursive: true, force: true });
  }
});

test('Nominatim search maps coordinates, shares a rate limit and caches repeated queries', { timeout: 5000 }, async (t) => {
  const fetchLocal = globalThis.fetch;
  const query = 'Москва, Тверская улица';
  const retryQuery = 'Нижний Новгород';
  const addresses = [`Россия, ${query}, 1`, `Россия, ${query}, 2`];
  let upstreamCalls = 0;
  const retryAttempts = [];
  let signalStarted;
  let finishSearch;
  const started = new Promise((resolve) => { signalStarted = resolve; });
  const searchGate = new Promise((resolve) => { finishSearch = resolve; });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const requestUrl = new URL(url);
    if (requestUrl.hostname !== 'geocoder.example.test') return fetchLocal(url, options);
    if (requestUrl.searchParams.get('q') === retryQuery) {
      retryAttempts.push(performance.now());
      return retryAttempts.length === 1 ? new Response(null, { status: 504 })
        : Response.json([{ display_name: retryQuery, lat: '56.32648', lon: '44.00514' }]);
    }
    upstreamCalls += 1;
    signalStarted();
    await searchGate;
    assert.equal(requestUrl.searchParams.get('q'), query);
    assert.equal(requestUrl.searchParams.get('format'), 'jsonv2');
    assert.equal(options.headers['User-Agent'], 'OtklikTest/1.0');
    return Response.json([
      { display_name: addresses[0], lat: '55.75789', lon: '37.61332' },
      { display_name: addresses[1], lat: '55.75750', lon: '37.61412' },
      { display_name: addresses[1], lat: '55.75800', lon: '37.61480' },
      { display_name: 'Invalid position', lat: '200', lon: '37' },
    ]);
  });

  const search = (value) => request('/locations/search', { method: 'POST', body: { query: value } });
  const pending = search(` ${query} `);
  await Promise.race([started, pending]);
  try {
    assert.equal((await search('Санкт-Петербург')).status, 429);
  } finally {
    finishSearch();
  }
  const result = await pending;
  assert.equal(result.status, 200);
  assert.deepEqual(result.data.results, [
    { address: addresses[0], latitude: 55.75789, longitude: 37.61332 },
    { address: addresses[1], latitude: 55.75750, longitude: 37.61412 },
  ]);

  assert.deepEqual(await search(query.toUpperCase()), result);
  assert.equal(upstreamCalls, 1);

  await delay(1150);
  assert.deepEqual(await search(retryQuery), {
    status: 200, data: { results: [{ address: retryQuery, latitude: 56.32648, longitude: 44.00514 }] },
  });
  assert.equal(retryAttempts.length, 2);
  assert.ok(retryAttempts[1] - retryAttempts[0] >= 1000);
});

test('Roles, moderation, incognito consent and durable deadlines', async (t) => {
  await t.test('Registration cannot create a moderator; API requires current role', async () => {
    const forbidden = await request('/auth/register', { method: 'POST', body: {
      name: 'Intruder', email: 'intruder@example.test', password: 'StudyPassword123!', role: 'moderator',
    } });
    assert.equal(forbidden.status, 400);
    candidate = await register('candidate', 'user');
    employer = await register('employer', 'employer');
    outsider = await register('outsider', 'employer');
    const staff = await register('staff', 'user');
    await db.run("UPDATE users SET role = 'moderator' WHERE id = ?", [staff.user.id]);
    moderator = staff; // Existing JWT uses the current DB role, not a stale client role.
    assert.equal((await request('/jobs', { method: 'POST', body: {} })).status, 401);
    assert.equal((await request('/jobs', { method: 'POST', token: candidate.token, body: {} })).status, 403);
    assert.equal((await request('/jobs/moderation', { token: employer.token })).status, 403);
    const forged = jwt.sign({}, 'wrong-secret', { subject: String(candidate.user.id) });
    assert.equal((await request('/auth/me', { token: forged })).status, 401);
    const expired = jwt.sign({}, process.env.JWT_SECRET, {
      subject: String(candidate.user.id), issuer: 'otklik-api', audience: 'otklik-web', expiresIn: -1,
    });
    assert.equal((await request('/auth/me', { token: expired })).status, 401);
  });

  await t.test('Self-registration normalizes email, starts a session and handles duplicate races', async () => {
    const body = { name: '  Новая соискательница  ', email: '  NewCandidate@Example.Test  ', password: 'NewPassword2026!', role: 'user' };
    const results = await Promise.all([
      request('/auth/register', { method: 'POST', body }),
      request('/auth/register', { method: 'POST', body }),
    ]);
    assert.deepEqual(results.map((result) => result.status).sort(), [201, 409]);
    const session = results.find((result) => result.status === 201).data;
    const duplicate = results.find((result) => result.status === 409).data;
    assert.match(duplicate.message, /почта уже зарегистрирована/);
    assert.equal(session.user.name, 'Новая соискательница');
    assert.equal(session.user.email, 'newcandidate@example.test');
    assert.equal(session.user.role, 'user');
    const me = await request('/auth/me', { token: session.token });
    assert.equal(me.status, 200);
    assert.equal(me.data.role, 'user');
    const account = await db.get('SELECT password_hash FROM users WHERE id = ?', [session.user.id]);
    assert.notEqual(account.password_hash, body.password);
    const login = await request('/auth/login', { method: 'POST', body: {
      email: 'NEWCANDIDATE@EXAMPLE.TEST', password: body.password,
    } });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.id, session.user.id);
    assert.equal((await request('/resumes/mine', { token: session.token })).status, 200);
    assert.equal((await request('/jobs/moderation', { token: session.token })).status, 403);
    // Вторая публичная роль тоже получает рабочую сессию сразу после регистрации.
    assert.equal((await request('/auth/me', { token: employer.token })).data.role, 'employer');
  });

  await t.test('Public registration rejects staff roles, injected privileges and invalid credentials', async () => {
    const body = { name: 'Новый пользователь', email: 'invalid@example.test', password: 'NewPassword2026!', role: 'user' };
    for (const role of ['moderator', 'admin', 'Moderator', '', null]) {
      assert.equal((await request('/auth/register', { method: 'POST', body: { ...body, role } })).status, 400);
    }
    for (const patch of [
      { role: undefined },
      { feedback_score: 100, moderated_by: moderator.user.id },
      { name: '   ' },
      { email: 'not-an-email' },
      { password: 'short' },
      { password: 'я'.repeat(40) },
    ]) {
      assert.equal((await request('/auth/register', { method: 'POST', body: { ...body, ...patch } })).status, 400);
    }
    assert.equal(await db.get('SELECT id FROM users WHERE email = ?', [body.email]), undefined);
  });

  await t.test('Only moderator publishes; mass assignment is rejected', async () => {
    const body = { title: 'React-разработчик', description: 'Разработка интерфейсов учебного сервиса', salary_min: 60000 };
    assert.equal((await request('/jobs', { method: 'POST', token: employer.token, body: { ...body, status: 'published' } })).status, 400);
    const created = await request('/jobs', { method: 'POST', token: employer.token, body });
    assert.equal(created.status, 201);
    assert.equal(created.data.status, 'pending');
    jobId = created.data.id;
    assert.equal((await request('/jobs')).data.length, 0);
    const decision = { status: 'published', note: 'Проверено модератором' };
    assert.equal((await request(`/jobs/${jobId}/moderation`, { method: 'PATCH', token: employer.token, body: decision })).status, 403);
    assert.equal((await request(`/jobs/${jobId}/moderation`, { method: 'PATCH', token: moderator.token, body: decision })).status, 200);
    assert.equal((await request('/jobs')).data.length, 1);
  });

  await t.test('Resume is required; repeated applications are rejected', async () => {
    const body = { job_id: jobId };
    assert.equal((await request('/applications', { method: 'POST', token: candidate.token, body })).status, 400);
    assert.equal((await request('/resumes/mine', { method: 'PUT', token: employer.token, body: {} })).status, 403);
    const resume = { headline: 'Frontend developer', skills: 'React, SQL', cases_text: 'Ускорил интерфейс на 30%',
      experience: 'Secret Company', phone: '+79991234567', incognito: true };
    assert.equal((await request('/resumes/mine', { method: 'PUT', token: candidate.token, body: resume })).status, 200);
    const result = await request('/applications', { method: 'POST', token: candidate.token, body: { ...body, cover_letter: 'Private name and contacts' } });
    assert.equal(result.status, 201);
    assert.equal(result.data.feedback_deadline, null);
    applicationId = result.data.id;
    assert.equal((await request('/applications', { method: 'POST', token: candidate.token, body })).status, 409);
  });

  await t.test('Ownership and safe projection prevent identity leaks; first open starts timer', async () => {
    const detailUrl = `/applications/${applicationId}`;
    const url = detailUrl + '/open';
    assert.equal((await request(url, { method: 'POST', token: outsider.token })).status, 404);
    assert.equal((await request(url, { method: 'POST', token: candidate.token })).status, 403);
    assert.equal((await request(detailUrl, { token: outsider.token })).status, 404);
    assert.equal((await request(detailUrl, { token: candidate.token })).status, 403);
    assert.equal((await request(detailUrl, { token: employer.token })).status, 409);
    const inbox = await request('/applications/incoming', { token: employer.token });
    assert.equal(inbox.data[0].opened_at, null);
    const opened = await request(url, { method: 'POST', token: employer.token });
    assert.equal(opened.status, 200);
    assert.equal(opened.data.feedback_deadline - opened.data.opened_at, 72 * 3600);
    assert.equal(opened.data.identity, null);
    assert.equal(opened.data.cover_letter, null);
    assert.equal(opened.data.skills, 'React, SQL');
    const refreshed = await request(detailUrl, { token: employer.token });
    assert.equal(refreshed.status, 200);
    assert.deepEqual(refreshed.data, opened.data);
    for (const result of [inbox, opened, refreshed]) {
      const serialized = JSON.stringify(result.data);
      for (const secret of ['candidate@example.test', '+79991234567', 'Secret Company', 'Private name and contacts']) {
        assert.equal(serialized.includes(secret), false, `leaked ${secret}`);
      }
    }
    const repeated = await request(url, { method: 'POST', token: employer.token });
    assert.equal(repeated.data.feedback_deadline, opened.data.feedback_deadline);
    const counts = await db.get('SELECT COUNT(*) AS count FROM feedback_penalties');
    assert.equal(counts.count, 0);
  });

  await t.test('Contact request reveals nothing until the applicant approves', async () => {
    const detailUrl = `/applications/${applicationId}`;
    const url = detailUrl + '/contact-request';
    assert.equal((await request(url, { method: 'POST', token: outsider.token })).status, 404);
    assert.equal((await request(url, { method: 'POST', token: employer.token })).status, 201);
    assert.equal((await request(url, { method: 'POST', token: employer.token })).status, 409);
    const pending = (await request(detailUrl, { token: employer.token })).data;
    assert.equal(pending.contact_status, 'pending');
    assert.equal(pending.identity, null);
    const mine = (await request('/applications/mine', { token: candidate.token })).data[0];
    const consentUrl = `/applications/contact-requests/${mine.contact_request_id}`;
    assert.equal((await request(consentUrl, { method: 'PATCH', token: employer.token, body: { status: 'approved' } })).status, 403);
    const secondCandidate = await register('secondcandidate', 'user');
    assert.equal((await request(consentUrl, { method: 'PATCH', token: secondCandidate.token, body: { status: 'approved' } })).status, 404);
    assert.equal((await request(consentUrl, { method: 'PATCH', token: candidate.token, body: { status: 'approved' } })).status, 200);
    const approved = (await request(detailUrl, { token: employer.token })).data;
    assert.equal(approved.contact_status, 'approved');
    assert.equal(approved.identity.email, 'candidate@example.test');
    assert.equal(approved.experience, 'Secret Company');
    assert.equal(approved.opened_at, pending.opened_at);
    assert.equal(approved.feedback_deadline, pending.feedback_deadline);
    assert.equal((await request(consentUrl, { method: 'PATCH', token: candidate.token, body: { status: 'rejected' } })).status, 404);
  });

  await t.test('Concurrent deadline checks penalize once and hide for 24h, then restore', async () => {
    const now = Math.floor(Date.now() / 1000);
    await db.run('UPDATE applications SET opened_at = ?, feedback_deadline = ? WHERE id = ?', [now - 259201, now - 1, applicationId]);
    await Promise.all([enforceFeedbackDeadlines(now), enforceFeedbackDeadlines(now)]);
    const user = await db.get('SELECT feedback_score FROM users WHERE id = ?', [employer.user.id]);
    assert.equal(user.feedback_score, 90);
    assert.equal((await db.get('SELECT COUNT(*) AS n FROM feedback_penalties')).n, 1);
    const job = await db.get('SELECT hidden_until FROM jobs WHERE id = ?', [jobId]);
    assert.equal(job.hidden_until, now + 86400);
    assert.equal((await request('/jobs')).data.length, 0);
    const secondCandidate = await db.get("SELECT id FROM users WHERE email = 'secondcandidate@example.test'");
    const secondResume = await db.run('INSERT INTO resumes (user_id, headline, skills) VALUES (?, ?, ?)', [secondCandidate.id, 'Designer', 'Figma']);
    // Hidden job cannot accept new applications, even with a valid candidate session.
    const login = await request('/auth/login', { method: 'POST', body: { email: 'secondcandidate@example.test', password: 'StudyPassword123!' } });
    assert.equal((await request('/applications', { method: 'POST', token: login.data.token, body: { job_id: jobId } })).status, 404);
    await db.run('UPDATE jobs SET hidden_until = ? WHERE id = ?', [now - 1, jobId]);
    assert.equal((await request('/jobs')).data.length, 1);
    await db.run('INSERT INTO applications (job_id, applicant_id, resume_id) VALUES (?, ?, ?)', [jobId, secondCandidate.id, secondResume.lastID]);
    await enforceFeedbackDeadlines(now + 86400 * 5);
    // Unopened applications have no deadline and cannot lower the rating.
    assert.equal((await db.get('SELECT feedback_score FROM users WHERE id = ?', [employer.user.id])).feedback_score, 90);
  });

  await t.test('Late decision still counts after downtime; transactions roll back', async () => {
    const now = Math.floor(Date.now() / 1000);
    const second = await db.get('SELECT id FROM applications WHERE id != ?', [applicationId]);
    await db.run(`UPDATE applications SET opened_at = ?, feedback_deadline = ?, status = 'accepted', decided_at = ? WHERE id = ?`,
      [now - 259210, now - 10, now - 5, second.id]);
    await enforceFeedbackDeadlines(now);
    assert.equal((await db.get('SELECT feedback_score FROM users WHERE id = ?', [employer.user.id])).feedback_score, 80);
    await assert.rejects(transaction(async (connection) => {
      await connection.run('UPDATE users SET feedback_score = 0 WHERE id = ?', [employer.user.id]);
      throw new Error('Rollback example');
    }), /Rollback example/);
    assert.equal((await db.get('SELECT feedback_score FROM users WHERE id = ?', [employer.user.id])).feedback_score, 80);
    assert.equal((await request(`/applications/${applicationId}/decision`, { method: 'PATCH', token: outsider.token, body: { status: 'accepted' } })).status, 404);
    assert.equal((await request(`/applications/${applicationId}/decision`, { method: 'PATCH', token: employer.token, body: { status: 'rejected' } })).status, 200);
    assert.equal((await request(`/applications/${applicationId}/decision`, { method: 'PATCH', token: employer.token, body: { status: 'accepted' } })).status, 409);
  });

  await t.test('An on-time decision avoids penalty; published spam can be blocked', async () => {
    const now = Math.floor(Date.now() / 1000);
    await db.run('DELETE FROM feedback_penalties WHERE application_id = ?', [applicationId]);
    await db.run('UPDATE applications SET opened_at = ?, feedback_deadline = ?, decided_at = ? WHERE id = ?',
      [now - 259210, now - 10, now - 11, applicationId]);
    await enforceFeedbackDeadlines(now);
    assert.equal((await db.get('SELECT COUNT(*) AS n FROM feedback_penalties WHERE application_id = ?', [applicationId])).n, 0);
    assert.equal((await request(`/jobs/${jobId}/moderation`, { method: 'PATCH', token: moderator.token,
      body: { status: 'blocked', note: 'Обнаружен спам' } })).status, 200);
    await db.run('UPDATE jobs SET hidden_until = NULL WHERE id = ?', [jobId]);
    assert.equal((await request('/jobs')).data.length, 0);
  });
  await t.test('Structured vacancy fields survive moderation and reach public search', async () => {
    const body = {
      title: 'Вакансия для персонального подбора', description: 'Проверка условий и графика для персонального подбора',
      salary_min: 100000, location_label: 'Москва, Тверская улица', latitude: 55.76, longitude: 37.61,
      schedule: 'flexible', work_format: 'hybrid', benefits: ['official', 'insurance'],
    };
    for (const patch of [
      { latitude: 91 }, { longitude: -181 }, { longitude: null },
      { schedule: 'invented' }, { work_format: 'invented' }, { benefits: ['bad'] },
      { benefits: ['official', 'official'] }, { benefits: 'official' }, { latitude: '55.7' },
      { feedback_score: 100 }, { location_label: 'x'.repeat(201) },
    ]) {
      assert.equal((await request('/jobs', { method: 'POST', token: employer.token, body: { ...body, ...patch } })).status, 400);
    }
    const created = await request('/jobs', { method: 'POST', token: employer.token, body });
    assert.equal(created.status, 201);
    const id = created.data.id;
    assert.deepEqual(created.data.benefits, body.benefits);
    assert.equal((await request('/jobs')).data.some((j) => j.id === id), false);
    const mine = (await request('/jobs/mine', { token: employer.token })).data.find((j) => j.id === id);
    assert.deepEqual(mine.benefits, body.benefits);
    const queued = (await request('/jobs/moderation', { token: moderator.token })).data.find((j) => j.id === id);
    assert.equal(queued.schedule, 'flexible');
    assert.deepEqual(queued.benefits, body.benefits);
    await request('/jobs/' + id + '/moderation', { method: 'PATCH', token: moderator.token,
      body: { status: 'published', note: 'Условия проверены' } });
    const found = (await request('/jobs')).data.find((j) => j.id === id);
    for (const key of ['salary_min', 'location_label', 'latitude', 'longitude', 'schedule', 'work_format', 'benefits']) {
      assert.deepEqual(found[key], body[key]);
    }
    assert.equal(found.moderated_by, undefined);
  });

  await t.test('Personal search includes older vacancies beyond the newest hundred', async () => {
    await transaction(async (connection) => {
      for (let i = 0; i < 101; i++) {
        await connection.run("INSERT INTO jobs (employer_id, title, description, status) VALUES (?, ?, ?, 'published')",
          [employer.user.id, 'Search vacancy ' + i, 'Проверка полноты списка вакансий']);
      }
    });
    const found = (await request('/jobs')).data;
    assert.equal(found.length, 102);
    assert.ok(found.some((j) => j.title === 'Вакансия для персонального подбора'));
    assert.ok(found.every((j) => Array.isArray(j.benefits)));
  });

});
