import { useState } from 'react';
import { Link } from 'react-router';
import { Copy, ExternalLink, Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../lib/api.js';
import { loadReminder, saveReminder, notificationsSupported, testReminder } from '../lib/reminder.js';
import Switch from '../components/ui/Switch.jsx';
import { ErrorMessage } from '../components/ui/Feedback.jsx';

// One settings row: what it is on the left, the control on the right. Stacks on a phone.
function Section({ id, title, description, children }) {
  return (
    <section aria-labelledby={`${id}-title`} className="grid gap-4 border-t border-line py-8 first:border-t-0 first:pt-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
      <div>
        <h2 id={`${id}-title`} className="text-base font-semibold">{title}</h2>
        <p id={`${id}-desc`} className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <div className="panel">{children}</div>
    </section>
  );
}

const THEMES = [
  ['light', 'Light', Sun],
  ['dark', 'Dark', Moon],
  ['system', 'System', Monitor],
];

// Three radio buttons drawn as cards, so arrow keys and screen readers work without extra code.
function ThemePicker() {
  const { choice, setTheme } = useTheme();
  return (
    <fieldset>
      <legend className="sr-only">Theme</legend>
      <div className="grid grid-cols-3 gap-2">
        {THEMES.map(([value, label, Icon]) => (
          <label key={value} className={`flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 bg-bg px-2 py-4 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-fg ${choice === value ? 'border-fg' : 'border-line text-muted hover:border-control'}`}>
            <input type="radio" name="theme" value={value} checked={choice === value} onChange={() => setTheme(value)} className="sr-only" />
            <Icon size={20} aria-hidden />
            {label}
          </label>
        ))}
      </div>
      <p className="mt-3 text-sm text-faint">{choice === 'system' ? 'Follows your device.' : 'Saved on this device.'}</p>
    </fieldset>
  );
}

export default function SettingsPage() {
  const { user, refresh } = useAuth();
  const showToast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [reminder, setReminder] = useState(loadReminder);
  const [permission, setPermission] = useState(notificationsSupported() ? Notification.permission : 'unsupported');

  const profileUrl = `${window.location.origin}/u/${user.login}`;

  async function setPublic(on) {
    setSaving(true);
    setError(null);
    try {
      await api('/api/me', { method: 'PATCH', body: { publicProfile: on } });
      await refresh();
      showToast(on ? 'Your profile is public' : 'Your profile is private', 'success');
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(profileUrl);
      showToast('Link copied', 'success');
    } catch {
      showToast('Could not copy. Select the link and copy it yourself.', 'error');
    }
  }

  function updateReminder(changes) {
    const next = { ...reminder, ...changes, lastSent: changes.time ? null : reminder.lastSent };
    setReminder(next);
    saveReminder(next);
  }

  // Turning the reminder on asks for permission first, from the click, as browsers require.
  async function toggleReminder(on) {
    if (on && Notification.permission !== 'granted') {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') return;
    }
    updateReminder({ enabled: on });
  }

  async function sendTest() {
    try {
      await testReminder();
    } catch (e) {
      showToast(e.message, 'error');
    }
  }

  const blocked = permission === 'denied';
  const unsupported = permission === 'unsupported';

  return (
    <div>
      <header className="pb-8">
        <h1 className="text-xl font-semibold">Settings</h1>
        <p className="mt-1 text-sm text-muted">Signed in as @{user.login}.</p>
      </header>

      <Section id="appearance" title="Appearance" description="Choose a light or dark look, or follow your device.">
        <ThemePicker />
      </Section>

      <Section id="profile" title="Public profile" description="Share your year heatmap, streaks and badges. Habit names stay private.">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p id="public-label" className="text-sm font-medium">Anyone with the link can see my profile</p>
            <p className="mt-1 text-sm text-faint">
              {user.publicProfile
                ? 'On. People can find you in search and follow your streak.'
                : 'Off. Only you can open your profile page, and nobody can find or follow you.'}
            </p>
          </div>
          <Switch checked={Boolean(user.publicProfile)} onChange={setPublic} disabled={saving} labelledBy="public-label" />
        </div>
        {error && <div className="mt-4"><ErrorMessage error={error} /></div>}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <p className="num flex h-10 min-w-0 flex-1 items-center overflow-hidden rounded-xl bg-bg px-4 text-sm text-muted"><span className="truncate">{profileUrl}</span></p>
          <button onClick={copyLink} disabled={!user.publicProfile} className="btn btn-secondary h-10"><Copy size={14} aria-hidden /> Copy</button>
          <Link to={`/u/${user.login}`} className="btn btn-ghost h-10"><ExternalLink size={14} aria-hidden /> View</Link>
        </div>
      </Section>

      <Section id="reminder" title="Evening reminder" description="A notification when something due today is still unticked. It works while StreakSync is open in a browser tab.">
        {unsupported ? (
          <p className="text-sm text-muted">This browser does not support notifications.</p>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p id="reminder-label" className="text-sm font-medium">Remind me in the evening</p>
                <p id="reminder-help" className="mt-1 text-sm text-faint">
                  {blocked ? "Notifications are blocked for this site. Allow them in your browser's site settings, then turn this on." : reminder.enabled ? `On, after ${reminder.time} each day.` : 'Off.'}
                </p>
              </div>
              <Switch checked={reminder.enabled && permission === 'granted'} onChange={toggleReminder} disabled={blocked} labelledBy="reminder-label" describedBy="reminder-help" />
            </div>
            <div className="mt-5 flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="reminder-time" className="label">Time</label>
                <input
                  id="reminder-time" type="time" value={reminder.time} className="field w-36"
                  onChange={(e) => e.target.value && updateReminder({ time: e.target.value })}
                />
              </div>
              <button onClick={sendTest} disabled={permission !== 'granted'} className="btn btn-secondary h-10">Send a test</button>
            </div>
          </>
        )}
      </Section>
    </div>
  );
}
