import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Bell, Lock, UserPlus, Users } from 'lucide-react';
import { api } from '../lib/api.js';
import { timeAgo, fullTime } from '../lib/time.js';
import { useNotifications } from '../context/NotificationsContext.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { ErrorMessage } from '../components/ui/Feedback.jsx';
import FollowButton from '../components/FollowButton.jsx';

// /notifications  Who followed you, newest first, with Follow back.
// Opening the page marks them seen (the bell clears), but the ones that were new stay marked
// "New" for this visit, so you can still tell what you hadn't seen.
export default function NotificationsPage() {
  const { version, setUnread } = useNotifications();
  const [state, setState] = useState({ items: null, error: null });
  const [fresh, setFresh] = useState(() => new Set()); // ids that were unread when they arrived here
  const [following, setFollowing] = useState({}); // actor id -> following, after a Follow back
  const loaded = useRef(false);

  const load = useCallback(async () => {
    const quiet = loaded.current; // a reload because new ones came in: keep showing the list meanwhile
    if (!quiet) setState({ items: null, error: null });
    try {
      const { items } = await api('/api/me/notifications', { background: quiet });
      loaded.current = true;
      const newOnes = items.filter((n) => !n.read);
      if (newOnes.length) setFresh((f) => new Set([...f, ...newOnes.map((n) => n.id)]));
      setState({ items, error: null });
      if (newOnes.length) {
        // Seen up to the newest one shown, so one arriving this second still counts as new.
        const r = await api('/api/me/notifications/read', { method: 'POST', body: { upTo: items[0].createdAt }, background: true }).catch(() => null);
        if (r) setUnread(r.unread);
      }
    } catch (error) {
      if (!quiet) setState({ items: null, error });
    }
  }, [setUnread]);

  useEffect(() => {
    load();
  }, [load, version]);

  const { items, error } = state;
  const newItems = items?.filter((n) => fresh.has(n.id)) ?? [];
  const earlier = items?.filter((n) => !fresh.has(n.id)) ?? [];
  const row = (n, i) => (
    <NotificationRow
      key={n.id} n={n} index={i} isNew={fresh.has(n.id)}
      following={n.actor ? following[n.actor.id] ?? n.isFollowing : false}
      onFollowChange={(v) => setFollowing((f) => ({ ...f, [n.actor.id]: v }))}
    />
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="text-xl font-semibold md:text-2xl">Notifications</h1>
        <p className="mt-1 text-sm text-muted">When someone follows you, it shows up here.</p>
      </header>

      {error ? (
        <ErrorMessage error={error} onRetry={load} />
      ) : !items ? (
        <section className="panel"><NotificationsSkeleton /></section>
      ) : items.length === 0 ? (
        <EmptyNotifications />
      ) : (
        <section className="panel space-y-5" aria-label="Notifications">
          {newItems.length > 0 && (
            <div>
              <h2 className="mb-2 px-0.5 text-xs font-semibold uppercase tracking-wide text-faint">New</h2>
              <ul className="-mx-2">{newItems.map(row)}</ul>
            </div>
          )}
          {earlier.length > 0 && (
            <div>
              {newItems.length > 0 && <h2 className="mb-2 px-0.5 text-xs font-semibold uppercase tracking-wide text-faint">Earlier</h2>}
              <ul className="-mx-2">{earlier.map((n, i) => row(n, newItems.length + i))}</ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function NotificationRow({ n, index, isNew, following, onFollowChange }) {
  const name = n.actor ? n.actor.name || n.actor.login : null;
  const when = new Date(n.createdAt);
  return (
    <li className="people-row people-row-enter" style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }} data-new={isNew || undefined}>
      <div className="people-row__inner">
        <div className={`flex min-h-16 items-center gap-3 rounded-2xl px-2 py-2.5 transition-colors ${isNew ? 'notif-new' : ''}`}>
          {n.actor ? (
            <Link to={`/u/${n.actor.login}`} className="relative shrink-0 rounded-full" tabIndex={-1} aria-hidden>
              <Avatar user={n.actor} size={44} />
              <span className="notif-kind"><UserPlus size={10} strokeWidth={2.75} /></span>
            </Link>
          ) : (
            <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-faint" aria-hidden>
              <Lock size={16} />
              <span className="notif-kind"><UserPlus size={10} strokeWidth={2.75} /></span>
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm leading-5">
              {n.actor ? (
                <Link to={`/u/${n.actor.login}`} className="font-semibold hover:underline">{name}</Link>
              ) : (
                <span className="font-semibold">Someone with a private profile</span>
              )}{' '}
              <span className="text-muted">followed you</span>
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-faint">
              <time dateTime={n.createdAt} title={fullTime.format(when)}>{timeAgo(n.createdAt)}</time>
              {isNew && <><span aria-hidden>·</span><span className="font-medium text-accent">New</span></>}
            </p>
          </div>
          {n.actor && (
            <FollowButton
              size="sm" login={n.actor.login} name={n.actor.name} following={following}
              followLabel="Follow back" onChange={(v) => onFollowChange(v)}
            />
          )}
        </div>
      </div>
    </li>
  );
}

function NotificationsSkeleton() {
  return (
    <ul className="-mx-2" role="status" aria-label="Loading notifications" aria-busy="true">
      {['w-44', 'w-36', 'w-52', 'w-40'].map((w, i) => (
        <li key={i} className="flex min-h-16 items-center gap-3 px-2 py-2.5">
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <span className="min-w-0 flex-1">
            <Skeleton className={`h-3.5 ${w}`} />
            <Skeleton className="mt-2 h-3 w-16" />
          </span>
          <Skeleton className="h-8 w-[92px] rounded-full" />
        </li>
      ))}
    </ul>
  );
}

function EmptyNotifications() {
  return (
    <section className="panel flex flex-col items-center px-6 py-12 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-surface-2 text-faint">
        <Bell size={24} aria-hidden />
      </span>
      <h2 className="mt-4 text-base font-semibold">No notifications yet</h2>
      <p className="mt-1 max-w-xs text-sm text-muted">When someone follows you, you'll see it here. Following people is a good way to get followed back.</p>
      <Link to="/friends" className="btn btn-primary mt-5"><Users size={15} aria-hidden /> Find friends</Link>
    </section>
  );
}
