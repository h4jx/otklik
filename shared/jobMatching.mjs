export const SCHEDULES = {
  unspecified: 'Не указан', five_two: '5/2', shifts: 'Сменный',
  flexible: 'Гибкий', part_time: 'Неполный день',
};
export const WORK_FORMATS = {
  unspecified: 'Не указан', onsite: 'На месте', hybrid: 'Гибрид', remote: 'Удалённо',
};
export const BENEFITS = {
  official: 'Официальное оформление', paid_leave: 'Оплачиваемый отпуск',
  insurance: 'ДМС', training: 'Обучение', meals: 'Питание',
};
export const CRITERIA = {
  salary: 'Зарплата', distance: 'Расстояние', schedule: 'График', conditions: 'Условия труда',
};
const WORKPLACE_ORDER = { known: 0, withoutCoordinates: 1, unspecified: 2 };
export const DEFAULT_PREFERENCES = {
  weights: { salary: 40, distance: 30, schedule: 20, conditions: 10 },
  targetSalary: '100000', maxDistanceKm: '5', latitude: '', longitude: '',
  originLabel: '',
  schedule: 'five_two', benefits: ['official', 'paid_leave'],
};
const number = (value) => !['string', 'number'].includes(typeof value) || (typeof value === 'string' && value.trim() === '')
  ? null : Number.isFinite(Number(value)) ? Number(value) : null;
const bounded = (value, min, max) => {
  const n = number(value);
  return n !== null && n >= min && n <= max ? n : null;
};
export function coordinates(latitude, longitude) {
  const lat = bounded(latitude, -90, 90);
  const lon = bounded(longitude, -180, 180);
  return lat === null || lon === null ? null : { latitude: lat, longitude: lon };
}
export function normalizePreferences(value) {
  const v = value && typeof value === 'object' ? value : {};
  const field = (key, min, max) => v[key] === undefined ? DEFAULT_PREFERENCES[key] : String(bounded(v[key], min, max) ?? '');
  const latitude = field('latitude', -90, 90);
  const longitude = field('longitude', -180, 180);
  return {
    weights: Object.fromEntries(Object.keys(CRITERIA).map((key) => [key,
      bounded(v.weights?.[key], 0, 100) ?? DEFAULT_PREFERENCES.weights[key]])),
    targetSalary: field('targetSalary', 1, 10000000),
    maxDistanceKm: field('maxDistanceKm', 0.1, 1000),
    latitude, longitude,
    originLabel: latitude !== '' && longitude !== '' && typeof v.originLabel === 'string'
      ? v.originLabel.trim().slice(0, 200) : '',
    schedule: v.schedule === 'any' || (Object.hasOwn(SCHEDULES, v.schedule) && v.schedule !== 'unspecified') ? v.schedule : DEFAULT_PREFERENCES.schedule,
    benefits: Array.isArray(v.benefits) ? [...new Set(v.benefits.filter((key) => Object.hasOwn(BENEFITS, key)))] : [...DEFAULT_PREFERENCES.benefits],
  };
}
export function activeWeights(preferences) {
  const p = normalizePreferences(preferences);
  return {
    salary: number(p.targetSalary) > 0 ? p.weights.salary : 0,
    distance: coordinates(p.latitude, p.longitude) && number(p.maxDistanceKm) > 0 ? p.weights.distance : 0,
    schedule: p.schedule !== 'any' ? p.weights.schedule : 0,
    conditions: p.benefits.length ? p.weights.conditions : 0,
  };
}
export function distanceKm(a, b) {
  const rad = (n) => n * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}
export function matchJob(job, preferences) {
  const p = normalizePreferences(preferences);
  const weights = activeWeights(p);
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  const values = {};
  const details = {};
  const target = number(p.targetSalary);
  values.salary = job.salary_min > 0 && target > 0 ? Math.min(1, job.salary_min / target) : null;
  details.salary = job.salary_min > 0 ? 'От ' + job.salary_min.toLocaleString('ru-RU') + ' ₽ при цели ' + Number(target).toLocaleString('ru-RU') + ' ₽' : 'Зарплата не указана';
  const origin = coordinates(p.latitude, p.longitude);
  const destination = coordinates(job.latitude, job.longitude);
  const km = origin && destination ? distanceKm(origin, destination) : null;
  const referenceKm = number(p.maxDistanceKm);
  values.distance = job.work_format === 'remote' ? 1 : km !== null && referenceKm > 0 ? referenceKm / Math.max(referenceKm, km) : null;
  details.distance = job.work_format === 'remote' ? 'Удалённая работа — дорога не нужна'
    : km !== null ? km.toFixed(1) + ' км по прямой при ориентире ' + p.maxDistanceKm + ' км' : 'Координаты места работы не указаны';
  let workplaceGroup = 'known';
  if (!destination && !job.location_label?.trim()) workplaceGroup = 'unspecified';
  else if (weights.distance > 0 && values.distance === null) workplaceGroup = 'withoutCoordinates';
  values.schedule = job.schedule && job.schedule !== 'unspecified' && Object.hasOwn(SCHEDULES, job.schedule) ? Number(job.schedule === p.schedule) : null;
  details.schedule = values.schedule === null ? 'График не указан' : SCHEDULES[job.schedule] + (values.schedule ? ' — совпадает' : ' — отличается от предпочтения');
  const benefits = Array.isArray(job.benefits) ? job.benefits : [];
  const found = p.benefits.filter((key) => benefits.includes(key));
  values.conditions = benefits.length && p.benefits.length ? found.length / p.benefits.length : null;
  details.conditions = benefits.length ? 'Совпало условий: ' + found.length + ' из ' + p.benefits.length : 'Условия для подбора не указаны';
  const breakdown = Object.keys(CRITERIA).filter((key) => weights[key] > 0).map((key) => ({
    key, label: CRITERIA[key], weight: weights[key] / total * 100,
    score: values[key] === null ? null : values[key] * 100,
    contribution: (values[key] ?? 0) * weights[key] / total * 100, detail: details[key],
  }));
  const rawScore = total ? breakdown.reduce((sum, item) => sum + item.contribution, 0) : null;
  const coverage = total ? breakdown.filter((item) => item.score !== null).reduce((sum, item) => sum + item.weight, 0) : 0;
  return { score: rawScore === null ? null : Math.round(rawScore * 10) / 10, rawScore, coverage: Math.round(coverage), breakdown, workplaceGroup };
}
export function rankJobs(jobs, preferences, sort = 'personal') {
  return jobs.map((job) => ({ ...job, match: matchJob(job, preferences) })).sort((a, b) =>
    WORKPLACE_ORDER[a.match.workplaceGroup] - WORKPLACE_ORDER[b.match.workplaceGroup]
    || (sort === 'personal' ? (b.match.rawScore ?? 0) - (a.match.rawScore ?? 0) : 0)
    || (b.created_at || 0) - (a.created_at || 0) || b.id - a.id);
}
