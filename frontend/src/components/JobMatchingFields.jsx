import { useState } from 'react';
import { SCHEDULES, WORK_FORMATS, BENEFITS } from '../../../shared/jobMatching.mjs';
import AddressSearch from './AddressSearch.jsx';

export default function JobMatchingFields({ onResolvingChange }) {
  const [point, setPoint] = useState(null);

  return <fieldset className="matching-fields">
    <legend>Данные для персонального подбора</legend>
    <p className="hint">Укажите фактические условия: соискатели смогут сравнить их со своими предпочтениями.</p>
    <AddressSearch label="Город и адрес места работы" name="location_label"
      onEdit={() => setPoint(null)} onSelect={setPoint} onResolvingChange={onResolvingChange} />
    <input type="hidden" name="latitude" value={point?.latitude ?? ''} />
    <input type="hidden" name="longitude" value={point?.longitude ?? ''} />
    <div className="preference-grid">
      <label className="field"><span>График работы</span><select name="schedule" defaultValue="unspecified">{Object.entries(SCHEDULES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label className="field"><span>Формат работы</span><select name="work_format" defaultValue="unspecified">{Object.entries(WORK_FORMATS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    </div>
    <fieldset className="benefit-picker"><legend>Что предлагает компания</legend>
      {Object.entries(BENEFITS).map(([key, label]) => <label className="checkbox" key={key}><input type="checkbox" name="benefits" value={key} /><span>{label}</span></label>)}
    </fieldset>
  </fieldset>;
}
