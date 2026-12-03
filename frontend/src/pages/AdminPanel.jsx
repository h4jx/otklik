import { api } from '../api/client.js';
import { useResource, useAction } from '../hooks/useResource.js';
import FormField from '../components/FormField.jsx';
import JobFacts from '../components/JobFacts.jsx';

const load = () => api('/jobs/moderation');
export default function AdminPanel() {
  const resource = useResource(load);
  const action = useAction();
  async function moderate(event, id) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action.run(async () => {
      await api(`/jobs/${id}/moderation`, { method: 'PATCH', body: Object.fromEntries(form) });
      await resource.refresh();
    }, 'Решение модератора сохранено');
  }
  return <><p className="eyebrow">ПАНЕЛЬ МОДЕРАТОРА</p><h1 className="page-title">Качество начинается здесь</h1><p className="muted">Проверьте описание и работодателя. Отклоните спам до публикации или заблокируйте опубликованную вакансию.</p>
    {(resource.error || action.error) && <p role="alert" className="error">{resource.error || action.error}</p>}
    {action.message && <p className="success" role="status">{action.message}</p>}
    {resource.loading && <p role="status">Загружаем очередь…</p>}
    <div className="job-grid">{resource.data?.map((job) => <article className="card panel" key={job.id}><span className="badge">{job.status === 'pending' ? 'Новая вакансия' : 'Опубликована'}</span><h2>{job.title}</h2><p>{job.employer_name}</p><JobFacts job={job} /><p className="pre-wrap">{job.description}</p><p>Доход от {job.salary_min.toLocaleString('ru-RU')} ₽</p>
      <form onSubmit={(event) => moderate(event, job.id)}><FormField label="Комментарий модератора" name="note" required minLength={3} maxLength={1000} />
        <label className="field"><span>Решение</span><select name="status">{job.status === 'pending' ? <><option value="published">Опубликовать</option><option value="rejected">Отклонить</option></> : <option value="blocked">Заблокировать</option>}</select></label><button className="button primary" disabled={action.busy}>Сохранить решение</button></form></article>)}</div>
    {resource.data?.length === 0 && <div className="empty card"><h3>Очередь пуста</h3><p>Новые вакансии появятся здесь автоматически.</p></div>}
  </>;
}
