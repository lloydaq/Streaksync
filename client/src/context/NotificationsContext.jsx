// The unread count behind the bell, kept fresh while the app is open.
// It checks in every minute while the tab is visible, and straight away when you come back to it.
// When the count goes up, a toast says who followed you (unless you are already on the page).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { useToast } from './ToastContext.jsx';

const POLL_MS = 60_000;
const NotificationsContext = createContext({ unread: 0, refresh: () => {}, setUnread: () => {}, version: 0 });

const who = (n) => n.actor?.name || n.actor?.login || 'Someone with a private profile';

export function NotificationsProvider({ children, onPage }) {
  const showToast = useToast();
  const [unread, setUnreadState] = useState(0);
  // Bumped when new ones arrive, so an open Notifications page knows to reload.
  const [version, setVersion] = useState(0);
  const known = useRef(null); // the last count we saw; null until the first answer
  const onPageRef = useRef(onPage);
  onPageRef.current = onPage;

  const setUnread = useCallback((n) => {
    known.current = n;
    setUnreadState(n);
  }, []);

  const refresh = useCallback(async () => {
    let n;
    try {
      ({ unread: n } = await api('/api/me/notifications/unread-count', { background: true }));
    } catch {
      return; // offline or signed out: try again next time
    }
    const before = known.current;
    known.current = n;
    setUnreadState(n);
    if (before === null || n <= before) return;
    setVersion((v) => v + 1);
    if (onPageRef.current) return; // the page shows them itself
    try {
      const { items } = await api('/api/me/notifications', { background: true });
      const fresh = items.filter((i) => !i.read).slice(0, n - before);
      if (fresh.length === 1) showToast(`${who(fresh[0])} followed you`, 'success');
      else if (fresh.length > 1) showToast(`${who(fresh[0])} and ${fresh.length - 1} ${fresh.length === 2 ? 'other' : 'others'} followed you`, 'success');
    } catch {
      // The badge already says it; the toast is a nicety.
    }
  }, [showToast]);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [refresh]);

  // "(2) StreakSync": the count in the browser tab, too.
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\) /, '');
    document.title = unread ? `(${unread > 9 ? '9+' : unread}) ${base}` : base;
  }, [unread]);
  useEffect(() => () => { document.title = document.title.replace(/^\(\d+\+?\) /, ''); }, []);

  return (
    <NotificationsContext.Provider value={{ unread, refresh, setUnread, version }}>
      {children}
    </NotificationsContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useNotifications = () => useContext(NotificationsContext);
