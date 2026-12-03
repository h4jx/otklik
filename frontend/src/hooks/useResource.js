import { useCallback, useEffect, useRef, useState } from 'react';

export function useResource(loader) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    try {
      const result = await loader();
      if (request === generation.current) { setData(result); setError(''); }
    } catch (cause) { if (request === generation.current) setError(cause.message); }
    finally { if (request === generation.current) setLoading(false); }
  }, [loader]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(refresh, 30_000);
    return () => { clearInterval(timer); generation.current++; };
  }, [refresh]);
  return { data, error, loading, refresh };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function run(action, success = '') {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); }
    catch (cause) { setError(cause.message); }
    finally { setBusy(false); }
  }
  return { busy, message, error, run };
}
