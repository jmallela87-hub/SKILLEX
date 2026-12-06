import { useCallback, useEffect, useRef, useState } from 'react';
import { toMessage } from '@/lib/errors';

/** Runs `fn` when deps change; exposes data/loading/error and a reload(). Ignores stale responses. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true); setError(null);
    try { const r = await run(); if (id === seq.current) setData(r); }
    catch (e) { if (id === seq.current) setError(toMessage(e)); }
    finally { if (id === seq.current) setLoading(false); }
  }, [run]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, setData, loading, error, reload };
}
