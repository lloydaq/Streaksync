// Who is signed in. Almost every page needs it, and it changes rarely, so it lives in a context.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { dismissSplash } from '../lib/splash.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); // initial state
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      let me = await api('/api/me');
      // Keep the server's idea of "today" in step with where the user really is.
      const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (browserTz && me.timezone !== browserTz) {
        me = await api('/api/me', { method: 'PATCH', body: { timezone: browserTz } }).catch(() => me);
      }
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // Async state initialization: load the user once when the app starts.
  useEffect(() => {
    refresh();
  }, [refresh]);

  // Once we know who is signed in, the first real screen can render: let it paint, then lift the
  // boot splash off it.
  useEffect(() => {
    if (loading) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(dismissSplash));
    return () => cancelAnimationFrame(id);
  }, [loading]);

  const loginDemo = async (who = 'demo') => {
    await api('/api/auth/demo', { method: 'POST', body: { who } });
    await refresh();
  };

  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  };

  return <AuthContext.Provider value={{ user, loading, refresh, loginDemo, logout }}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
