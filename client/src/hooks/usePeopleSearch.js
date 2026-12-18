// Search people with public profiles as the user types: 200ms after the last key, and answers to
// older queries are dropped so a slow reply can never overwrite a newer one.
// Returns { results, loading, error, setResults }: results is null while the box is empty.
import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';

export function usePeopleSearch(q) {
  const [state, setState] = useState({ results: null, loading: false, error: null });
  const seq = useRef(0);

  useEffect(() => {
    const query = q.trim();
    const mine = ++seq.current;
    if (!query) {
      setState({ results: null, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    const t = setTimeout(async () => {
      try {
        const results = await api(`/api/users/search?q=${encodeURIComponent(query)}`);
        if (mine === seq.current) setState({ results, loading: false, error: null });
      } catch (error) {
        if (mine === seq.current) setState({ results: null, loading: false, error });
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  const setResults = (fn) => setState((s) => ({ ...s, results: fn(s.results) }));
  return { ...state, setResults };
}
