import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.js';
import { useResource, useAction } from '../hooks/useResource.js';
import FormField from '../components/FormField.jsx';
import Countdown from '../components/Countdown.jsx';
import JobMatchingFields from '../components/JobMatchingFields.jsx';
import JobFacts from '../components/JobFacts.jsx';

const load = async () => {
  const [jobs, applications] = await Promise.all([api('/jobs/mine'), api('/applications/incoming')]);
  return { jobs, applications };
};
const jobLabels = { pending: 'На модерации', published: 'Опубликована', rejected: 'Отклонена', blocked: 'Заблокирована' };
const decisionLabels = { pending: 'Ожидает решения', accepted: 'Принят', rejected: 'Отклонён' };
const contactLabels = { pending: 'Запрос ожидает согласия.', rejected: 'Кандидат отказал в доступе.' };
const applicationRefreshMs = 5_000;

export default function DashboardEmployer() {
  const resource = useResource(load);
  const action = useAction();
  const { user, refreshUser } = useAuth();
  const [selected, setSelected] = useState(null);
  const [matchingFieldsKey, setMatchingFieldsKey] = useState(0);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const selectedId = selected?.id;

  useEffect(() => {
    if (!selectedId || action.busy) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer = setTimeout(refreshSelected, applicationRefreshMs);

    async function refreshSelected() {
      try {
        const view = await api(`/applications/${selectedId}`, { signal });
        if (!signal.aborted) setSelected((current) => current?.id === selectedId ? view : current);
      } catch {
        // A temporary connection failure leaves the card in place until the next refresh.
      } finally {
        if (!signal.aborted) timer = setTimeout(refreshSelected, applicationRefreshMs);
      }
    }

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selectedId, action.busy]);

  async function create(event) {
    event.preventDefault();
    if (resolvingAddress) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    await action.run(async () => {
      await api('/jobs', { method: 'POST', body: { ...data, salary_min: Number(data.salary_min),
        latitude: data.latitude === '' ? null : Number(data.latitude),
        longitude: data.longitude === '' ? null : Number(data.longitude),
        benefits: new FormData(form).getAll('benefits') } });
      form.reset();
      setResolvingAddress(false);
      setMatchingFieldsKey((key) => key + 1);
      await resource.refresh();
    }, 'Вакансия отправлена на модерацию');
  }
  async function open(id) {
    await action.run(async () => {
      setSelected(null);
      setSelected(await api(`/applications/${id}/open`, { method: 'POST' }));
      await resource.refresh(); await refreshUser();
    });
  }
  async function decide(status) {
    const id = selected.id;
    await action.run(async () => {
      await api(`/applications/${id}/decision`, { method: 'PATCH', body: { status } });
      setSelected((current) => current?.id === id ? { ...current, status } : current);
      await resource.refresh(); await refreshUser();
    }, 'Ответ отправлен кандидату');
  }
  async function requestContacts() {
    const id = selected.id;
    await action.run(async () => {
      await api(`/applications/${id}/contact-request`, { method: 'POST' });
      setSelected((current) => current?.id === id ? { ...current, contact_status: 'pending' } : current);
    }, 'Кандидат увидит запрос в личном кабинете');
  }
  return <><p className="eyebrow">КАБИНЕТ РАБОТОДАТЕЛЯ · РЕЙТИНГ {user.feedback_score}/100</p><h1 className="page-title">Найдите своего человека</h1>
    {(resource.error || action.error) && <p role="alert" className="error">{resource.error || action.error}</p>}
    {action.message && <p className="success" role="status">{action.message}</p>}
    {resource.loading && <p role="status">Загружаем кабинет…</p>}
    <div className="dashboard-grid"><section className="card panel"><h2>Новая вакансия</h2><form onSubmit={create}>
      <FormField label="Название" name="title" required minLength={3} maxLength={120} />
      <FormField label="Задачи и требования" name="description" multiline required minLength={20} maxLength={10000} />
      <FormField label="Доход от, ₽ (0 — по договорённости)" name="salary_min" type="number" required min={0} max={10000000} defaultValue={0} />
      <JobMatchingFields key={matchingFieldsKey} onResolvingChange={setResolvingAddress} />
      <button className="button primary" disabled={action.busy || resolvingAddress}>Отправить на проверку ↗</button>
    </form><h2 className="subheading">Мои вакансии</h2>
      {resource.data?.jobs.length === 0 && <p className="muted">Создайте первую вакансию.</p>}
      {resource.data?.jobs.map((job) => <div className="list-row" key={job.id}><strong>{job.title}</strong><span>{jobLabels[job.status]}</span><JobFacts job={job} />
        {job.hidden_until > Date.now() / 1000 && <small className="error">Скрыта до {new Date(job.hidden_until * 1000).toLocaleString('ru-RU')}</small>}
        {job.moderation_note && <small>{job.moderation_note}</small>}</div>)}
    </section><section className="panel"><h2>Входящие отклики</h2><p className="hint">Открытие отклика запускает таймер на 72 часа. Запрос контактов его не останавливает.</p>
      {resource.data?.applications.length === 0 && <p className="muted">Здесь появятся кандидаты.</p>}
      {resource.data?.applications.map((item) => <article className="card application-card" key={item.id}><p className="eyebrow">{item.title}</p><h3>Кандидат #{item.id} · {item.headline}</h3><p>{decisionLabels[item.status]}</p><Countdown deadline={item.feedback_deadline} status={item.status} /><div><button className="text-button" disabled={action.busy} onClick={() => open(item.id)}>Открыть отклик →</button></div></article>)}
      {selected && <article className="card candidate-detail"><div className="section-heading"><h2>{selected.identity?.name || `Кандидат #${selected.id}`}</h2><button className="text-button" onClick={() => setSelected(null)}>Закрыть</button></div>
        <Countdown deadline={selected.feedback_deadline} status={selected.status} />
        <h3>{selected.headline}</h3><p className="skills">{selected.skills}</p><h4>Кейсы</h4><p className="pre-wrap">{selected.cases_text || 'Не указаны'}</p>
        <h4>Опыт</h4><p className="pre-wrap">{selected.experience || 'Не указан'}</p>
        <div className="consent-box" aria-live="polite">
          {selected.identity ? <><h4>Контакты</h4><p>{selected.identity.email}</p><p>{selected.identity.phone || 'Телефон не указан'}</p></>
            : <><p>Кандидат в режиме инкогнито.</p>{selected.contact_status ? <p>{contactLabels[selected.contact_status]}</p>
              : <button className="button ghost" disabled={action.busy} onClick={requestContacts}>Запросить контакты</button>}</>}
        </div>
        {selected.cover_letter && <><h4>Сопроводительное письмо</h4><p className="pre-wrap">{selected.cover_letter}</p></>}
        {selected.status === 'pending' && <div className="actions"><button className="button primary" disabled={action.busy} onClick={() => decide('accepted')}>Принять</button><button className="button ghost" disabled={action.busy} onClick={() => decide('rejected')}>Отклонить</button></div>}
      </article>}
    </section></div></>;
}
