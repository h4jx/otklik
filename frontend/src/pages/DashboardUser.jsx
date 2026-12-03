import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import FormField from '../components/FormField.jsx';
import Countdown from '../components/Countdown.jsx';
import { useResource, useAction } from '../hooks/useResource.js';

const load = async () => {
  const [resume, applications] = await Promise.all([api('/resumes/mine'), api('/applications/mine')]);
  return { resume, applications };
};
const emptyResume = { headline: '', skills: '', cases_text: '', experience: '', phone: '', incognito: true };
const labels = { pending: 'На рассмотрении', accepted: 'Принят', rejected: 'Отклонён' };

export default function DashboardUser() {
  const resource = useResource(load);
  const action = useAction();
  const [form, setForm] = useState(null);
  useEffect(() => {
    if (resource.data && form === null) {
      const resume = resource.data.resume;
      setForm(resume ? Object.fromEntries(Object.keys(emptyResume).map((key) => [key, resume[key]])) : emptyResume);
    }
  }, [resource.data, form]);
  function field(key, label, multiline = false) {
    return <FormField label={label} multiline={multiline} value={form[key]} required={['headline', 'skills'].includes(key)}
      maxLength={{ headline: 120, skills: 1000, cases_text: 5000, experience: 5000, phone: 50 }[key]}
      minLength={key === 'headline' ? 3 : key === 'skills' ? 2 : undefined}
      onChange={(event) => setForm({ ...form, [key]: event.target.value })} />;
  }
  async function submit(event) {
    event.preventDefault();
    await action.run(async () => { await api('/resumes/mine', { method: 'PUT', body: form }); await resource.refresh(); }, 'Резюме сохранено');
  }
  async function consent(id, status) {
    await action.run(async () => { await api(`/applications/contact-requests/${id}`, { method: 'PATCH', body: { status } }); await resource.refresh(); }, 'Решение о контактах сохранено');
  }
  return <><p className="eyebrow">ЛИЧНЫЙ КАБИНЕТ</p><h1 className="page-title">Ваши навыки — на первом месте</h1>
    {(resource.error || action.error) && <p className="error" role="alert">{resource.error || action.error}</p>}
    {action.message && <p className="success" role="status">{action.message}</p>}
    {resource.loading && <p role="status">Загружаем кабинет…</p>}
    <div className="dashboard-grid"><section className="card panel"><h2>Моё резюме</h2>
      {form && <form onSubmit={submit}>
        {field('headline', 'Желаемая должность')}{field('skills', 'Навыки и стек')}{field('cases_text', 'Кейсы: задача → результат', true)}
        <p className="hint">В инкогнито навыки и кейсы видны работодателю. Не указывайте в них имя, ссылки на личные профили, контакты или названия компаний.</p>
        {field('experience', 'Опыт: компании и обязанности', true)}{field('phone', 'Телефон')}
        <label className="checkbox"><input type="checkbox" checked={form.incognito} onChange={(event) => setForm({ ...form, incognito: event.target.checked })} /><span><strong>Режим инкогнито</strong><small>Имя, почта, телефон и опыт скрыты до вашего согласия.</small></span></label>
        <p className="hint">Настройки действуют и на отправленные отклики. Одобренный запрос сохраняет доступ этому работодателю.</p>
        <button className="button primary" disabled={action.busy}>Сохранить резюме</button>
      </form>}
    </section><section className="panel"><h2>Мои отклики</h2>
      {resource.data?.applications.length === 0 && <p className="muted">Пока нет откликов. Сохраните резюме и выберите вакансию.</p>}
      {resource.data?.applications.map((item) => <article key={item.id} className="card application-card"><h3>{item.title}</h3><p>{labels[item.status]}</p>
        <Countdown deadline={item.feedback_deadline} status={item.status} />
        {Boolean(item.feedback_breached) && <p className="error">Работодатель пропустил срок. Его рейтинг снижен, вакансия временно скрыта.</p>}
        {item.contact_status === 'pending' && <div className="consent-box"><strong>Работодатель запросил контакты</strong><p>Разрешить доступ к имени, почте, телефону и опыту?</p><div className="actions"><button className="button primary" disabled={action.busy} onClick={() => consent(item.contact_request_id, 'approved')}>Разрешить</button><button className="button ghost" disabled={action.busy} onClick={() => consent(item.contact_request_id, 'rejected')}>Отказать</button></div></div>}
        {item.contact_status === 'approved' && <p className="success">Вы разрешили доступ к контактам.</p>}
        {item.contact_status === 'rejected' && <p className="muted">Вы отказали в доступе к контактам.</p>}
      </article>)}
    </section></div></>;
}
