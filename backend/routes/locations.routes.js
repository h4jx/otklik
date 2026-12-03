import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { setTimeout as delay } from 'node:timers/promises';
import { coordinates } from '../../shared/jobMatching.mjs';
import { config } from '../config/env.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
const limitSearch = rateLimit({
  windowMs: 60_000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { message: 'Слишком много запросов адреса. Повторите поиск через минуту.' },
});

const cache = new Map();
const cacheLifetimeMs = 24 * 60 * 60 * 1000;
const cacheLimit = 500;
const requestIntervalMs = 1100;
const transientStatuses = new Set([500, 502, 503, 504]);
let activeSearch;
let nextRequestAt = 0;

async function requestNominatim(url) {
  // Both attempts count toward the shared limit for this API process.
  nextRequestAt = performance.now() + requestIntervalMs;
  let response;
  try {
    response = await fetch(url, {
      headers: { 'User-Agent': config.nominatimUserAgent, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000), redirect: 'error',
    });
  } catch (error) {
    const timedOut = error.name === 'TimeoutError' || error.cause?.code === 'UND_ERR_CONNECT_TIMEOUT';
    console.warn('[Nominatim] Ошибка соединения', error.cause?.code ?? error.name);
    return { status: timedOut ? 504 : 502, retryable: true };
  }

  if (!response.ok) {
    console.warn('[Nominatim] HTTP', response.status);
    const retryAfter = response.headers.get('retry-after');
    const retryAfterMs = /^\d+$/.test(retryAfter ?? '') ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now();
    const pauseMs = Number.isFinite(retryAfterMs) ? Math.max(0, retryAfterMs) : 0;
    if (response.status === 429 || (response.status === 503 && pauseMs > 0)) {
      nextRequestAt = Math.max(nextRequestAt, performance.now() + Math.max(60_000, pauseMs));
      return { status: 429 };
    }
    return { status: response.status === 504 ? 504 : 502, retryable: transientStatuses.has(response.status) };
  }

  try {
    const places = await response.json();
    if (!Array.isArray(places)) throw new TypeError('Expected a list of places');
    const seenAddresses = new Set();
    const results = places.flatMap((place) => {
      const address = typeof place?.display_name === 'string' ? place.display_name.trim() : '';
      const point = coordinates(place?.lat, place?.lon);
      if (!address || !point || seenAddresses.has(address)) return [];
      seenAddresses.add(address);
      return [{ address, ...point }];
    });
    return { results };
  } catch (error) {
    const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
    console.warn('[Nominatim] Ошибка чтения ответа', error.name);
    return { status: timedOut ? 504 : 502, retryable: timedOut };
  }
}

async function searchNominatim(query) {
  if (!URL.canParse(config.nominatimSearchUrl)) return { status: 502 };
  const url = new URL(config.nominatimSearchUrl);
  if (!['https:', 'http:'].includes(url.protocol)) return { status: 502 };
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '5');
  url.searchParams.set('accept-language', 'ru,en');

  const result = await requestNominatim(url);
  if (!result.retryable) return result;
  await delay(Math.max(0, Math.ceil(nextRequestAt - performance.now())));
  return requestNominatim(url);
}

router.post('/search', limitSearch, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const query = typeof req.body?.query === 'string' ? req.body.query.trim().replace(/\s+/g, ' ') : '';
  if (query.length < 3 || query.length > 200) {
    return res.status(400).json({ message: 'Введите адрес или ориентир длиной от 3 до 200 символов.' });
  }

  const key = query.toLowerCase();
  const cached = cache.get(key);
  if (cached?.expiresAt > Date.now()) return res.json({ results: cached.results });
  cache.delete(key);

  if (activeSearch?.key !== key) {
    const now = performance.now();
    if (activeSearch || now < nextRequestAt) {
      const retryAfter = Math.max(1, Math.ceil((nextRequestAt - now) / 1000));
      return res.set('Retry-After', String(retryAfter)).status(429).json({ message: 'Поиск занят. Повторите через несколько секунд.' });
    }
    activeSearch = { key, promise: searchNominatim(query).then((result) => {
      if (result.results) {
        if (cache.size >= cacheLimit) cache.delete(cache.keys().next().value);
        cache.set(key, { results: result.results, expiresAt: Date.now() + cacheLifetimeMs });
      }
      activeSearch = undefined;
      return result;
    }) };
  }

  const { results, status } = await activeSearch.promise;
  if (status === 429) {
    const seconds = Math.max(1, Math.ceil((nextRequestAt - performance.now()) / 1000));
    return res.set('Retry-After', String(seconds)).status(429).json({ message: 'Nominatim просит подождать. Повторите поиск позже.' });
  }
  if (status === 504) return res.status(504).json({ message: 'Nominatim не ответил вовремя. Повторите поиск.' });
  if (status === 502) return res.status(502).json({ message: 'Не удалось получить ответ от Nominatim. Повторите поиск позже.' });
  res.json({ results });
}));

export default router;
