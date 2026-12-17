import { NavLink, Outlet, useNavigate } from 'react-router';
import { LayoutDashboard, Trophy, Info, LogOut, Flame } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import Avatar from '../components/ui/Avatar.jsx';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/challenges', label: 'Challenges', icon: Trophy },
  { to: '/about', label: 'About', icon: Info },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const link = ({ isActive }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-surface-2 text-fg' : 'text-muted hover:bg-surface-2 hover:text-fg'}`;

  return (
    <div className="min-h-screen bg-bg text-fg md:flex">
      <aside className="flex shrink-0 flex-col border-b border-line bg-surface p-4 md:sticky md:top-0 md:h-screen md:w-60 md:border-b-0 md:border-r">
        <div className="mb-6 flex items-center gap-2 text-lg font-semibold">
          <Flame className="text-heat-4" aria-hidden /> StreakSync
        </div>
        <nav className="flex gap-1 md:flex-col" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={link}>
              <Icon size={18} aria-hidden /> <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="mt-4 flex items-center gap-3 border-t border-line pt-4 md:mt-auto">
          <Avatar user={user} size={32} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.name || user.login}</p>
            <p className="truncate text-xs text-muted">@{user.login}</p>
          </div>
          <button onClick={handleLogout} className="rounded p-1 text-muted hover:text-fg" aria-label="Sign out" title="Sign out">
            <LogOut size={18} />
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
