import { Fragment, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.js';
import { useAction, useResource } from '../hooks/useResource.js';
import JobCard from '../components/JobCard.jsx';
import PriorityPanel from '../components/PriorityPanel.jsx';
import otklikMark from '../assets/otklik-mark.png';
import { DEFAULT_PREFERENCES, normalizePreferences, rankJobs, activeWeights } from '../../../shared/jobMatching.mjs';

const loadJobs = () => api('/jobs', { token: null });
const workplaceHeadings = {
  withoutCoordinates: 'Место работы указано без координат',
  unspecified: 'Вакансии без указанного места работы',
};
export default function Jobs() {
  const { user } = useAuth();
  return <JobsContent key={user?.id ?? 'guest'} user={user} />;
}
function JobsContent({ user }) {
  const navigate = useNavigate();
  const resource = useResource(loadJobs);
  const action = useAction();
  const [search, setSearch] = useState('');
  const [applied, setApplied] = useState([]);
  const [sort, setSort] = useState('personal');
  const storageKey = 'otklik:job-priorities:v1:' + (user?.id ?? 'guest');
  const [preferences, setPreferences] = useState(() => {
    try { return normalizePreferences(JSON.parse(localStorage.getItem(storageKey))); }
    catch { return normalizePreferences(DEFAULT_PREFERENCES); }
  });
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(preferences)); setStorageError(false); }
    catch { setStorageError(true); }
  }, [preferences, storageKey]);
  const totalWeight = Object.values(activeWeights(preferences)).reduce((a, b) => a + b, 0);
  const query = search.trim().toLowerCase();
  const jobs = useMemo(() => rankJobs((resource.data || []).filter((job) =>
    (job.title + ' ' + job.description + ' ' + job.employer_name + ' ' + job.location_label).toLowerCase().includes(query)),
    preferences, sort), [resource.data, query, preferences, sort]);
  async function apply(id) {
    if (!user) { navigate('/login', { state: { from: '/jobs' } }); return; }
    await action.run(async () => {
      await api('/applications', { method: 'POST', body: { job_id: id } });
      setApplied((ids) => [...ids, id]);
    }, 'Отклик отправлен. Его статус появится в личном кабинете.');
  }
  return <>
    <section className="hero"><p className="eyebrow">МЕНЬШЕ ОЖИДАНИЯ. БОЛЬШЕ ВОЗМОЖНОСТЕЙ.</p>
      <h1>Найдите работу.<br /><em>Получите ответ.</em></h1>
      <p>Здесь ценят ваше время и ваши навыки.<br />Откликайтесь анонимно — знакомьтесь на своих условиях.</p>
      <label className="search"><span aria-hidden="true">⌕</span><input aria-label="Поиск вакансий" placeholder="Должность, навык, компания или адрес" value={search} onChange={(event) => setSearch(event.target.value)} /><span className="search-label">Найти своё ↗</span></label>
      <div className="hero-details"><span>✓ Ответ за 72 часа после просмотра</span><span>◈ Анонимное резюме</span><span>✓ Подбор по вашим приоритетам</span></div>
      <img className="hero-art" src={otklikMark} alt="" width="160" height="160" />
    </section>
    <PriorityPanel preferences={preferences} onChange={setPreferences} storageError={storageError} />
    <section className="results"><div className="section-heading"><div><p className="eyebrow">СЛЕДУЮЩИЙ ШАГ</p><h2>Вакансии для вас {resource.data && <span className="count">{jobs.length}</span>}</h2></div>
      <label className="sort-control"><span>Порядок вакансий</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option value="personal">По моим приоритетам</option><option value="newest">Сначала новые</option></select></label>
    </div>
      <p role="status" className="hint">{sort === 'personal' && totalWeight ? 'В каждой группе выше вакансии с большим баллом по вашим приоритетам.' : 'В каждой группе сначала новые вакансии.'}</p>
      {(resource.error || action.error) && <p role="alert" className="error">{resource.error || action.error}</p>}
      {action.message && <p role="status" className="success">{action.message}</p>}
      {resource.loading && <p role="status">Загружаем вакансии…</p>}
      {resource.data && (jobs.length ? <div className="job-grid">{jobs.map((job, index) => {
        const group = job.match.workplaceGroup;
        const heading = group !== jobs[index - 1]?.match.workplaceGroup && workplaceHeadings[group];
        return <Fragment key={job.id}>
          {heading && <h3 className="job-group-heading">{heading}</h3>}
          <JobCard job={job} onApply={apply} applied={applied.includes(job.id)} busy={action.busy || Boolean(user && user.role !== 'user')} />
        </Fragment>;
      })}</div>
        : <div className="empty card"><span>↗</span>{resource.data.length > 0
          ? <><h3>Попробуйте другой запрос</h3><p>По вашему запросу вакансии не найдены.</p></>
          : <><h3>Новые возможности скоро появятся</h3><p>Опубликованные вакансии появятся здесь после проверки модератором.</p></>}</div>)}
    </section>
  </>;
}
