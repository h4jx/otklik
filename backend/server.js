import { config } from './config/env.js';
import { initDb } from './config/db.js';
import { createApp } from './app.js';
import { enforceFeedbackDeadlines } from './services/feedbackService.js';
import { ensureModerator } from './services/moderatorBootstrap.js';

const db = await initDb();
if (await ensureModerator(db) === 'ready') console.log('Moderator account is ready.');
// Обрабатываем просрочки после простоя: дедлайны хранятся в SQLite.
await enforceFeedbackDeadlines();
const server = createApp().listen(config.port, () => console.log(`API: http://localhost:${config.port}`));
let checking = false;
const timer = setInterval(async () => {
  if (checking) return;
  checking = true;
  try { await enforceFeedbackDeadlines(); } catch (error) { console.error(error); }
  finally { checking = false; }
}, 60_000);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    clearInterval(timer);
    server.close(async () => { await db.close(); process.exit(0); });
  });
}
