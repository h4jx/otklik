import { SCHEDULES, WORK_FORMATS, BENEFITS, coordinates } from '../../../shared/jobMatching.mjs';

export default function JobFacts({ job }) {
  const benefits = Array.isArray(job.benefits) ? job.benefits : [];
  const point = coordinates(job.latitude, job.longitude);
  return <div className="job-facts">
    <span>{job.location_label?.trim() || (point ? point.latitude + '°, ' + point.longitude + '°' : 'Место работы не указано')}</span>
    <span>{job.schedule !== 'unspecified' && SCHEDULES[job.schedule] ? 'График ' + SCHEDULES[job.schedule] : 'График не указан'}</span>
    {job.work_format !== 'unspecified' && WORK_FORMATS[job.work_format] && <span>{WORK_FORMATS[job.work_format]}</span>}
    {benefits.map((key) => BENEFITS[key] && <span key={key}>{BENEFITS[key]}</span>)}
  </div>;
}
