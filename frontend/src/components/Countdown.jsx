import { useEffect, useState } from 'react';

export default function Countdown({ deadline, status }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (status !== 'pending') return <span className="badge">Решение получено</span>;
  if (!deadline) return <span className="badge neutral">Ожидает открытия</span>;
  const left = Math.max(0, deadline - Math.floor(now / 1000));
  const hours = Math.floor(left / 3600);
  const minutes = Math.floor(left % 3600 / 60);
  const seconds = left % 60;
  return <span className={`badge ${left ? '' : 'danger'}`}>
    {left ? `До ответа ${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}` : 'Срок ответа истёк'}
  </span>;
}
