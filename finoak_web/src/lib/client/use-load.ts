'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Data लाओ + loading/error/reload — हर page इसी से।
 * deps बदलें (जैसे filter) तो दोबारा लाता है; पुराना जवाब देर से आए तो अनदेखा।
 */
export function useLoad<T>(loader: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loaderRef = useRef(loader);
  const requestId = useRef(0);
  const key = JSON.stringify(deps);

  useEffect(() => {
    loaderRef.current = loader;
  });

  const reload = useCallback(async () => {
    requestId.current = requestId.current + 1;
    const mine = requestId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await loaderRef.current();
      if (mine === requestId.current) {
        setData(result);
      }
    } catch (caught) {
      if (mine === requestId.current) {
        setError(errorText(caught));
      }
    } finally {
      if (mine === requestId.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [key, reload]);

  return { data, error, loading, reload, setData };
}

/** Error को text में। */
export function errorText(caught: unknown): string {
  return caught instanceof Error ? caught.message : 'Something went wrong';
}
