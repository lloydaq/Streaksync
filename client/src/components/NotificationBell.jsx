import { NavLink } from 'react-router';
import { Bell } from 'lucide-react';
import { useNotifications } from '../context/NotificationsContext.jsx';

export const badgeText = (n) => (n > 9 ? '9+' : String(n));
export const bellLabel = (n) => (n ? `Notifications, ${n} unread` : 'Notifications');

// The bell in the phone's top bar. The badge pops in when the count changes (keyed on it).
export default function NotificationBell() {
  const { unread } = useNotifications();
  return (
    <NavLink
      to="/notifications"
      className={({ isActive }) => `btn btn-icon relative size-11 ${isActive ? 'text-fg' : ''}`}
      aria-label={bellLabel(unread)}
      title="Notifications"
    >
      <Bell size={18} aria-hidden className={unread ? 'bell-ring' : ''} key={unread ? `ring-${unread}` : 'still'} />
      {unread > 0 && (
        <span key={unread} className="notif-badge absolute right-1.5 top-1.5" aria-hidden>
          {badgeText(unread)}
        </span>
      )}
    </NavLink>
  );
}
