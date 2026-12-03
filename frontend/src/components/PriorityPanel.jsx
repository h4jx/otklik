import { useState } from 'react';
import { CRITERIA, SCHEDULES, BENEFITS, DEFAULT_PREFERENCES, activeWeights, coordinates } from '../../../shared/jobMatching.mjs';
import AddressSearch from './AddressSearch.jsx';

export default function PriorityPanel({ preferences: p, onChange, storageError }) {
  const [originRemoved, setOriginRemoved] = useState(false);
  const [searchKey, setSearchKey] = useState(0);
  const weights = activeWeights(p);
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  const update = (key, value) => onChange((current) => ({ ...current, [key]: value }));
  const resetSearch = () => setSearchKey((key) => key + 1);

  function setOrigin(latitude, longitude, originLabel = '') {
    onChange((current) => ({ ...current, latitude: String(latitude), longitude: String(longitude), originLabel }));
  }

  function selectAddress(result) {
    setOriginRemoved(false);
    setOrigin(result.latitude, result.longitude, result.address.slice(0, 200));
  }

  function resetPreferences() {
    setOriginRemoved(false);
    onChange(structuredClone(DEFAULT_PREFERENCES));
    resetSearch();
  }

  function removeOrigin() {
    setOrigin('', '');
    resetSearch();
    setOriginRemoved(true);
  }
  const invalidSalary = p.targetSalary !== '' && (!Number.isFinite(Number(p.targetSalary)) || Number(p.targetSalary) < 1 || Number(p.targetSalary) > 10000000);
  const invalidDistance = p.maxDistanceKm !== '' && (!Number.isFinite(Number(p.maxDistanceKm)) || Number(p.maxDistanceKm) < 0.1 || Number(p.maxDistanceKm) > 1000);
  const origin = coordinates(p.latitude, p.longitude);
  return <section className="card priority-panel" aria-labelledby="priority-title">
    <div className="priority-heading"><div><p className="eyebrow">ВАША РАБОТА — ВАШИ ПРИОРИТЕТЫ</p><h2 id="priority-title">Что важно именно вам?</h2></div>
      <button type="button" className="text-button" onClick={resetPreferences}>Сбросить настройки</button></div>
    <p className="hint">Настройте важность от 0 до 100. Рядом показана доля критерия в итоговом балле среди включённых критериев. Вакансии пересчитываются сразу.</p>
    <div className="priority-sliders">{Object.entries(CRITERIA).map(([key, label]) => <label className="priority-slider" key={key}>
      <span><strong>{label}</strong><output>{weights[key] && total ? (weights[key] / total * 100).toFixed(1) + '% итогового балла' : 'Не учитывается'}</output></span>
      <input aria-label={'Важность: ' + label} type="range" min="0" max="100" step="1" value={p.weights[key]}
        aria-valuetext={p.weights[key] + ' из 100'} onChange={(event) => update('weights', { ...p.weights, [key]: Number(event.target.value) })} />
      <small>Важность: {p.weights[key]}/100</small>
    </label>)}</div>
    <div className="preference-grid">
      <label className="field"><span>Желаемый доход от, ₽ в месяц</span><input type="number" min="1" max="10000000" value={p.targetSalary} placeholder="100000" onChange={(event) => update('targetSalary', event.target.value)} /></label>
      <label className="field"><span>Предпочтительный график</span><select value={p.schedule} onChange={(event) => update('schedule', event.target.value)}>
        <option value="any">Любой — не учитывать</option>{Object.entries(SCHEDULES).filter(([key]) => key !== 'unspecified').map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="field"><span>Ориентир расстояния, км</span><input type="number" min="0.1" max="1000" step="0.1" value={p.maxDistanceKm} onChange={(event) => update('maxDistanceKm', event.target.value)} /></label>
    </div>
    <AddressSearch key={searchKey} label="Откуда ехать на работу" initialAddress={p.originLabel} publicLandmark onSelect={selectAddress} />
    {origin && <button type="button" className="text-button" onClick={removeOrigin}>Удалить точку</button>}
    <p className="hint">{origin ? `${p.originLabel ? `Точка отсчёта — ${p.originLabel}.` : 'Точка задана.'} Расстояние считаем по прямой. В пределах ориентира включительно вакансия получает все баллы за расстояние. За его пределами балл постепенно снижается. Удалённая работа получает максимум.` : 'Расстояние начнёт влиять на подбор, когда вы укажете свою точку.'}</p>
    {(invalidSalary || invalidDistance) && <p role="alert" className="error">Укажите доход от 1 до 10 000 000 ₽ и расстояние от 0,1 до 1 000 км. Критерий с некорректным ориентиром временно не учитывается.</p>}
    {originRemoved && <p role="status" className="hint">Точка удалена.</p>}
    <fieldset className="benefit-picker"><legend>Какие условия вам нужны?</legend>{Object.entries(BENEFITS).map(([key, label]) => <label className="checkbox" key={key}>
      <input type="checkbox" checked={p.benefits.includes(key)} onChange={(event) => update('benefits', event.target.checked ? [...p.benefits, key] : p.benefits.filter((item) => item !== key))} /><span>{label}</span>
    </label>)}</fieldset>
    {!total && <p role="status" className="hint">Нет включённых критериев. Задайте важность хотя бы одного критерия и его предпочтения. Пока показываем сначала новые вакансии.</p>}
    <p className="hint">Баллы отражают совпадение предпочтений с данными работодателя. Если данных нет, критерий даёт 0 баллов. Настройки и ваша точка сохраняются только в этом браузере и не передаются работодателям.</p>
    {storageError && <p className="hint">Браузер не разрешил сохранение настроек. Они будут действовать до ухода со страницы.</p>}
  </section>;
}
