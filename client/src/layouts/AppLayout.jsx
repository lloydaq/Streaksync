import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { CalendarCheck, Trophy, Info, LogOut, UserRound, Settings, Flame, Keyboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { StatsProvider, useStats } from '../context/StatsContext.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Logo from '../components/ui/Logo.jsx';
import Modal from '../components/ui/Modal.jsx';
import { useEveningReminder } from '../lib/reminder.js';
import { isTyping } from '../lib/keys.js';

const navFor = (user) => [
  { to: '/', label: 'Today', icon: CalendarCheck, end: true },
  { to: '/challenges', label: 'Challenges', icon: Trophy },
  { to: `/u/${user.login}`, label: 'Profile', icon: UserRound },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/about', label: 'About', icon: Info },
];

const SHORTCUTS = [
  ['N', 'New habit (on Today)'],
  ['1 – 9', 'Tick or untick that habit (on Today)'],
  ['G then T', 'Go to Today'],
  ['G then C', 'Go to Challenges'],
  ['?', 'Show these shortcuts'],
];

// The streak, always in view: in the sidebar on a computer, as a pill in the top bar on a phone.
function StreakCard() {
  const { data } = useStats();
  const d = data?.dashboard;
  const pct = d && d.scheduledToday ? (d.doneToday / d.scheduledToday) * 100 : 0;
  return (
    <div className="rounded-2xl bg-surface p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-surface-2">
          <Flame size={18} className={d?.currentStreak ? 'text-accent' : 'text-faint'} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="num text-xl font-semibold leading-6">
            {d ? d.currentStreak.toLocaleString('en') : '–'}
            <span className="ml-1 text-sm font-normal text-faint">{d?.currentStreak === 1 ? 'day' : 'days'}</span>
          </p>
          <p className="text-xs text-faint">{d?.freezes ? `${d.freezes} ${d.freezes === 1 ? 'freeze' : 'freezes'} banked` : 'Current streak'}</p>
        </div>
      </div>
      <div className="mt-4">
        <div className="num mb-1.5 flex justify-between text-xs text-faint">
          <span>Today</span>
          <span>{d ? `${d.doneToday} of ${d.scheduledToday}` : ''}</span>
        </div>
        <div className="track" aria-hidden><span className="transition-[width] duration-500" style={{ width: `${pct}%` }} /></div>
      </div>
    </div>
  );
}

function StreakPill() {
  const { data } = useStats();
  const d = data?.dashboard;
  if (!d) return null;
  return (
    <span className="num flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-sm" aria-label={`${d.currentStreak}-day streak`}>
      <Flame size={14} className={d.currentStreak ? 'text-accent' : 'text-faint'} aria-hidden /> {d.currentStreak}
    </span>
  );
}

function Shell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const NAV = navFor(user);
  const [help, setHelp] = useState(false);
  useEveningReminder(true);

  // App-wide shortcuts: "?" for help, "g" then a letter to move between screens.
  useEffect(() => {
    let pendingG = false;
    let timer;
    function onKey(e) {
      if (isTyping(e) || document.querySelector('[role="dialog"]')) return;
      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setHelp(true);
      } else if (e.key === 'g') {
        pendingG = true;
        clearTimeout(timer);
        timer = setTimeout(() => (pendingG = false), 1000);
      } else if (pendingG && (e.key === 't' || e.key === 'c')) {
        pendingG = false;
        navigate(e.key === 't' ? '/' : '/challenges');
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      clearTimeout(timer);
    };
  }, [navigate]);

  // A new screen starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const sideLink = ({ isActive }) =>
    `flex h-9 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${isActive ? 'bg-surface-2 text-fg' : 'text-nav hover:bg-surface hover:text-fg'}`;
  const tabLink = ({ isActive }) =>
    `relative flex flex-1 flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] font-medium transition-colors ${isActive ? 'text-fg' : 'text-faint'}`;

  return (
    <div className="min-h-screen bg-bg text-fg">
      {/* Computer: a labelled sidebar on the page ground. */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto border-r border-rule bg-bg px-4 pb-4 pt-5 lg:flex">
        <NavLink to="/" className="mb-7 flex items-center gap-2 px-2 text-[15px] font-semibold" aria-label="StreakSync home">
          <Logo /> StreakSync
        </NavLink>
        <nav className="flex flex-col gap-0.5" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={sideLink}>
              <Icon size={17} aria-hidden /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-3 pt-6">
          <StreakCard />
          <button onClick={() => setHelp(true)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-faint transition-colors hover:bg-surface hover:text-fg">
            <Keyboard size={14} aria-hidden /> Keyboard shortcuts
            <kbd className="ml-auto rounded-md bg-surface-2 px-1.5 py-0.5 font-sans text-[11px]">?</kbd>
          </button>
          <div className="flex items-center gap-3 border-t border-rule px-1 pt-4">
            <Avatar user={user} size={32} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.name || user.login}</p>
              <p className="truncate text-xs text-faint">@{user.login}</p>
            </div>
            <button onClick={handleLogout} className="btn btn-icon h-9" aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
          </div>
        </div>
      </aside>

      {/* Phone and tablet: a slim top bar, and the screens in a bottom tab bar. */}
      <header className="sticky top-0 z-30 border-b border-rule bg-bg pt-[env(safe-area-inset-top)] lg:hidden">
        <div className="flex h-14 items-center gap-3 px-4 md:px-6">
          <NavLink to="/" className="flex items-center gap-2 text-[15px] font-semibold" aria-label="StreakSync home">
            <Logo /> StreakSync
          </NavLink>
          <div className="ml-auto flex items-center gap-1">
            <StreakPill />
            <button onClick={handleLogout} className="btn btn-icon size-11" aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
          </div>
        </div>
      </header>

      <main className="lg:pl-60">
        <div key={location.pathname} className="page-enter mx-auto max-w-[1480px] px-4 pb-28 pt-6 md:px-6 md:pt-8 lg:px-8 lg:pb-12 2xl:px-12">
          {children ?? <Outlet />}
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t border-rule bg-bg pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={tabLink}>
            {({ isActive }) => (
              <>
                <span className={`absolute top-0 h-0.5 w-8 rounded-full transition-colors ${isActive ? 'bg-fg' : 'bg-transparent'}`} aria-hidden />
                <Icon size={21} aria-hidden /> {label}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {help && (
        <Modal title="Keyboard shortcuts" onClose={() => setHelp(false)}>
          <ul className="divide-y divide-line">
            {SHORTCUTS.map(([keys, what]) => (
              <li key={keys} className="flex items-center justify-between gap-4 py-3 text-sm">
                <span className="text-muted">{what}</span>
                <kbd className="num shrink-0 rounded-lg bg-raised px-2.5 py-1 font-sans text-xs">{keys}</kbd>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}

// The shell shares today's stats with every screen inside it. Routes render through <Outlet />;
// a page that can also be seen signed out (a public profile) passes itself as children.
export default function AppLayout({ children }) {
  return (
    <StatsProvider>
      <Shell>{children}</Shell>
    </StatsProvider>
  );
}
