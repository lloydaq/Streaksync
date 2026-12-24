import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { CalendarCheck, Trophy, Info, LogOut, UserRound, Users, Settings, Flame, Keyboard, Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { StatsProvider, useStats } from '../context/StatsContext.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Logo from '../components/ui/Logo.jsx';
import Modal from '../components/ui/Modal.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useEveningReminder } from '../lib/reminder.js';
import { isTyping } from '../lib/keys.js';
import GlassTabBar from '../components/GlassTabBar.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import NotificationBell, { badgeText, bellLabel } from '../components/NotificationBell.jsx';
import { NotificationsProvider, useNotifications } from '../context/NotificationsContext.jsx';

const navFor = (user) => [
  { to: '/', label: 'Today', icon: CalendarCheck, end: true },
  { to: '/challenges', label: 'Challenges', icon: Trophy },
  { to: `/u/${user.login}`, label: 'Profile', icon: UserRound },
  // The phone tab bar keeps five tabs; Friends is reached from Today and your profile there.
  { to: '/friends', label: 'Friends', icon: Users, sidebarOnly: true },
  // On a phone the bell sits in the top bar instead.
  { to: '/notifications', label: 'Notifications', icon: Bell, sidebarOnly: true, badge: true },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/about', label: 'About', icon: Info },
];

// Which tab a path belongs to, or -1 for a screen that is not one of them.
// A habit's page opens from Today, and a challenge's from Challenges, so they light those tabs.
function activeTab(nav, pathname) {
  if (pathname === '/' || pathname.startsWith('/habits/')) return 0;
  return nav.findIndex((n, i) => i > 0 && (pathname === n.to || pathname.startsWith(`${n.to}/`)));
}

const SHORTCUTS = [
  ['N', 'New habit (on Today)'],
  ['1 – 9', 'Tick or untick that habit (on Today)'],
  ['G then T', 'Go to Today'],
  ['G then C', 'Go to Challenges'],
  ['G then F', 'Go to Find friends'],
  ['G then N', 'Go to Notifications'],
  ['/', 'Search people (on Find friends)'],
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
          {d ? (
            <p className="num text-xl font-semibold leading-6">
              {d.currentStreak.toLocaleString('en')}
              <span className="ml-1 text-sm font-normal text-faint">{d.currentStreak === 1 ? 'day' : 'days'}</span>
            </p>
          ) : (
            <span className="flex h-6 items-center"><Skeleton className="h-5 w-16" /></span>
          )}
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
  if (!d) return <span role="status" aria-label="Loading streak"><Skeleton className="h-8 w-14 rounded-full" /></span>;
  return (
    <span className="num flex h-8 items-center gap-1.5 rounded-full bg-surface px-3 text-sm" aria-label={`${d.currentStreak}-day streak`}>
      <Flame size={14} className={d.currentStreak ? 'text-accent' : 'text-faint'} aria-hidden /> {d.currentStreak}
    </span>
  );
}

// The unread count beside Notifications in the sidebar.
function SidebarBadge() {
  const { unread } = useNotifications();
  if (!unread) return null;
  return <span key={unread} className="notif-badge ml-auto" aria-hidden>{badgeText(unread)}</span>;
}

function Shell({ children }) {
  const { user, logout } = useAuth();
  const { unread } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const NAV = navFor(user);
  const TABS = NAV.filter((n) => !n.sidebarOnly);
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
      } else if (pendingG && ['t', 'c', 'f', 'n'].includes(e.key)) {
        pendingG = false;
        navigate({ t: '/', c: '/challenges', f: '/friends', n: '/notifications' }[e.key]);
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

  return (
    <div className="min-h-screen bg-bg text-fg">
      {/* Computer: a labelled sidebar on the page ground. */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto border-r border-rule bg-bg px-4 pb-4 pt-5 lg:flex">
        <div className="mb-7 flex items-center justify-between gap-2">
          <NavLink to="/" className="flex items-center gap-2 px-2 text-[15px] font-semibold" aria-label="StreakSync home">
            <Logo /> StreakSync
          </NavLink>
          <ThemeToggle size={16} />
        </div>
        <nav className="flex flex-col gap-0.5" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink key={to} to={to} end={end} className={sideLink} aria-label={badge ? bellLabel(unread) : undefined}>
              <Icon size={17} aria-hidden /> {label}
              {badge && <SidebarBadge />}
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

      {/* Phone and tablet: a slim top bar. */}
      <header className="sticky top-0 z-30 border-b border-rule bg-bg pt-[env(safe-area-inset-top)] lg:hidden">
        <div className="flex h-14 items-center gap-3 px-4 md:px-6">
          <NavLink to="/" className="flex items-center gap-2 text-[15px] font-semibold" aria-label="StreakSync home">
            <Logo /> StreakSync
          </NavLink>
          <div className="ml-auto flex items-center gap-1">
            <StreakPill />
            <NotificationBell />
            <ThemeToggle className="size-11" />
            <button onClick={handleLogout} className="btn btn-icon size-11" aria-label="Sign out" title="Sign out"><LogOut size={17} /></button>
          </div>
        </div>
      </header>

      <main className="lg:pl-60">
        <div key={location.pathname} className="page-enter mx-auto max-w-[1480px] px-4 pb-[calc(env(safe-area-inset-bottom)+7.5rem)] pt-6 md:px-6 md:pt-8 lg:px-8 lg:pb-12 2xl:px-12">
          {children ?? <Outlet />}
        </div>
      </main>

      {/* Phone and tablet: the screens in a floating glass tab bar. */}
      <GlassTabBar items={TABS} activeIndex={activeTab(TABS, location.pathname)} />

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
  const { user } = useAuth();
  const { pathname } = useLocation();
  return (
    <StatsProvider>
      <NotificationsProvider key={user.login} onPage={pathname === '/notifications'}>
        <Shell>{children}</Shell>
      </NotificationsProvider>
    </StatsProvider>
  );
}
