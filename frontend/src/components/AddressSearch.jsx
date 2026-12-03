import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../api/client.js';

export default function AddressSearch({ label, name, initialAddress = '', publicLandmark = false, onEdit, onSelect, onResolvingChange }) {
  const inputId = useId();
  const input = useRef(null);
  const firstResult = useRef(null);
  const controller = useRef(null);
  const [address, setAddress] = useState(initialAddress);
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState('');
  const [searching, setSearching] = useState(false);
  useEffect(() => () => controller.current?.abort(), []);

  function edit(value) {
    controller.current?.abort();
    setAddress(value);
    setResults([]);
    setStatus('');
    setSearching(false);
    onResolvingChange?.(false);
    onEdit?.();
  }

  async function search() {
    const query = address.trim();
    if (searching || query.length < 3) return;
    const request = new AbortController();
    controller.current = request;
    setSearching(true);
    setResults([]);
    setStatus('Ищем место…');
    onResolvingChange?.(true);
    try {
      const { results: matches } = await api('/locations/search', {
        token: null, method: 'POST', body: { query }, signal: request.signal,
      });
      if (request.signal.aborted) return;
      setResults(matches);
      setStatus(matches.length ? 'Выберите подходящее место.' : 'Ничего не найдено. Уточните запрос или добавьте город.');
    } catch (error) {
      if (!request.signal.aborted) {
        setStatus(error instanceof TypeError ? 'Не удалось выполнить поиск. Проверьте подключение и повторите попытку.' : error.message);
      }
    } finally {
      if (!request.signal.aborted) {
        setSearching(false);
        onResolvingChange?.(false);
      }
    }
  }

  function select(result) {
    setAddress(result.address.slice(0, 200));
    setResults([]);
    setStatus('Точка выбрана для расчёта расстояния.');
    onSelect(result);
    input.current?.focus();
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      search();
    } else if (event.key === 'ArrowDown' && firstResult.current) {
      event.preventDefault();
      firstResult.current.focus();
    }
  }

  return <div className="address-search">
    <label className="address-label" htmlFor={inputId}>{label}</label>
    <p className="hint" id={`${inputId}-privacy`}>{publicLandmark
      ? 'Ищите публичный ориентир, например станцию метро или площадь. Не вводите домашний адрес или личные данные.'
      : 'Укажите публичный адрес места работы. Не вводите личные данные.'}</p>
    <div className="address-search-row">
      <div className="field"><input ref={input} id={inputId} name={name} value={address} maxLength={200} autoComplete="off"
        aria-describedby={`${inputId}-privacy`} placeholder={publicLandmark ? 'Город, станция метро или площадь' : 'Город, улица, дом'}
        onChange={(event) => edit(event.target.value)} onKeyDown={handleKey} /></div>
      <button type="button" className="button ghost" disabled={searching || address.trim().length < 3} onClick={search}>Найти адрес</button>
    </div>
    <p className="hint address-provider"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></p>
    {status && <p className="hint" role="status">{status}</p>}
    {results.length > 0 && <ul className="address-results" aria-label="Найденные адреса">
      {results.map((result, index) => <li key={index}>
        <button ref={index === 0 ? firstResult : null} type="button" onClick={() => select(result)}>{result.address}</button>
      </li>)}
    </ul>}
  </div>;
}
