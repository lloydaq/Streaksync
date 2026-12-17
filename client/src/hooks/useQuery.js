// Loads a GraphQL query when the component mounts (async state initialization) and again
// whenever the variables change. Returns { data, error, loading, reload }.
import { useCallback, useEffect, useState } from 'react';
import { graphQLFetch } from '../lib/graphQLFetch.js';

export function useQuery(query, variables) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const key = JSON.stringify(variables ?? {});

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setState((s) => ({ ...s, loading: true }));
    try {
      const data = await graphQLFetch(query, JSON.parse(key));
      setState({ data, error: null, loading: false });
    } catch (error) {
      setState((s) => ({ data: quiet ? s.data : null, error, loading: false }));
    }
  }, [query, key]);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
}
