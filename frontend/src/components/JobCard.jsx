import JobFacts from './JobFacts.jsx';

export default function JobCard({ job, onApply, applied, busy }) {
  const match = job.match;
  return <article className="card job-card">
    <div className="card-top"><span className="company-avatar">{job.employer_name.slice(0, 1).toUpperCase()}</span>
      <span className="company-name">{job.employer_name}</span><span className="badge">Ответ за 72 ч после просмотра</span></div>
    <h3>{job.title}</h3><p className="salary">{job.salary_min ? 'от ' + job.salary_min.toLocaleString('ru-RU') + ' ₽' : 'Доход по договорённости'}</p>
    <JobFacts job={job} />
    <p className="job-description">{job.description}</p>
    {match?.score !== null && match?.score !== undefined && <div className="match-result">
      <div className="match-heading"><strong>{match.score.toFixed(1)} / 100</strong><span>по вашим приоритетам</span></div>
      <meter min="0" max="100" value={match.score} aria-label="Балл соответствия" />
      <details><summary>Почему такой балл?</summary>
        <p className="hint">Есть данные для {match.coverage}% выбранных приоритетов. Это оценка совпадения, а не вероятность трудоустройства.</p>
        <ul className="match-breakdown">{match.breakdown.map((item) => <li key={item.key}>
          <div><strong>{item.label}</strong><span>+{item.contribution.toFixed(1)} из {item.weight.toFixed(1)}</span></div>
          <small>{item.detail}{item.score === null ? '. Нет данных — 0 баллов.' : ''}</small>
        </li>)}</ul>
      </details>
    </div>}
    <div className="job-footer"><span className="muted">Рейтинг ответов <strong>{job.feedback_score}/100</strong></span>
      <button className="button primary" disabled={busy || applied} onClick={() => onApply(job.id)}>
        {applied ? 'Отклик отправлен ✓' : 'Откликнуться ↗'}</button></div>
  </article>;
}
