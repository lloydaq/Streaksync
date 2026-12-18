// The evening reminder lives in this browser only (localStorage), and it can only fire while
// a StreakSync tab is open: there is no push server. useEveningReminder runs in the app shell.
import { useEffect } from 'react';
import { graphQLFetch } from './graphQLFetch.js';

const KEY = 'streaksync.reminder';
const DASH = `query reminder { dashboard { doneToday scheduledToday currentStreak freezes } }`;

export const notificationsSupported = () => typeof window !== 'undefined' && 'Notification' in window;

export function loadReminder() {
  try {
    return { enabled: false, time: '20:00', lastSent: null, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return { enabled: false, time: '20:00', lastSent: null };
  }
}

export function saveReminder(reminder) {
  localStorage.setItem(KEY, JSON.stringify(reminder));
}

// What the notification says, from today's numbers. null when nothing is left to do.
export function reminderText(d) {
  const left = d.scheduledToday - d.doneToday;
  if (left <= 0) return null;
  let text = `${left} ${left === 1 ? 'habit' : 'habits'} left today.`;
  if (d.doneToday === 0 && d.currentStreak > 0) {
    text += d.freezes > 0
      ? ` A freeze will cover today, but one tick keeps your ${d.currentStreak}-day streak growing.`
      : ` Tick one to keep your ${d.currentStreak}-day streak.`;
  }
  return text;
}

export function showReminder(body) {
  const n = new Notification('StreakSync', { body, icon: '/favicon.svg', tag: 'streaksync-evening' });
  n.onclick = () => {
    window.focus();
    n.close();
  };
}

// The local date as YYYY-MM-DD (en-CA formats dates that way).
const localDay = (now) => now.toLocaleDateString('en-CA');
const localTime = (now) => now.toTimeString().slice(0, 5);

// Checks once a minute. Sends at most one reminder a day, after the chosen time, and only
// when something due today is still unticked.
export function useEveningReminder(enabled) {
  useEffect(() => {
    if (!enabled || !notificationsSupported()) return undefined;
    let busy = false;
    async function check() {
      const r = loadReminder();
      const now = new Date();
      if (busy || !r.enabled || Notification.permission !== 'granted') return;
      if (localTime(now) < r.time || r.lastSent === localDay(now)) return;
      busy = true;
      try {
        saveReminder({ ...r, lastSent: localDay(now) }); // first, so a second tab does not send it too
        const { dashboard } = await graphQLFetch(DASH);
        const body = reminderText(dashboard);
        if (body) showReminder(body);
      } catch {
        // offline or signed out: try again tomorrow
      } finally {
        busy = false;
      }
    }
    check();
    const timer = setInterval(check, 60_000);
    return () => clearInterval(timer);
  }, [enabled]);
}

export async function testReminder() {
  const { dashboard } = await graphQLFetch(DASH);
  showReminder(reminderText(dashboard) ?? 'All done for today. This is how your evening reminder will look.');
}
