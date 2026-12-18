import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Copy, Lock, Search, Share2, X } from 'lucide-react';
import Card from '../components/ui/Card.jsx';
import { useApi } from '../hooks/useApi.js';
import { usePeopleSearch } from '../hooks/usePeopleSearch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { ErrorMessage } from '../components/ui/Feedback.jsx';
import PeopleList, { PeopleListSkeleton } from '../components/PeopleList.jsx';

// Suggestions you waved away stay hidden on this device. Kept per user, capped so it can't grow forever.
const dismissedKey = (login) => `streaksync:dismissed-suggestions:${login}`;
function loadDismissed(login) {
  try {
    return new Set(JSON.parse(localStorage.getItem(dismissedKey(login)) || '[]'));
  } catch {
    return new Set();
  }
}
function saveDismissed(login, set) {
  try {
    localStorage.setItem(dismissedKey(login), JSON.stringify([...set].slice(-200)));
  } catch { /* private mode: dismissals just last for this visit */ }
}

const LEAVE_MS = 260; // matches the .people-row fold in index.css

// /friends  Find people to follow: search, suggestions with the reason for each, and an invite link.
export default function FriendsPage() {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const search = usePeopleSearch(q);
  const searching = q.trim().length > 0;
  const inputRef = useRef(null);

  // "/" focuses the search box, as on GitHub.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function searchFollowChanged(person, following) {
    search.setResults((rs) => rs?.map((p) => (p.id === person.id ? { ...p, isFollowing: following } : p)));
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold md:text-2xl">Find friends</h1>
        <p className="mt-1 text-sm text-muted">Follow people to see their streaks on your Today page, and who has ticked today.</p>
      </header>

      <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-12 lg:gap-5">
        <div className="space-y-3.5 lg:col-span-8">
          <label className="relative block">
            <span className="sr-only">Search by name or GitHub login</span>
            <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
            <input
              ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} maxLength={39} type="search"
              placeholder="Search by name or GitHub login" autoComplete="off" autoCapitalize="none" spellCheck={false}
              className="field h-12 rounded-full bg-surface pl-11 pr-11 text-[15px] [&::-webkit-search-cancel-button]:hidden"
            />
            {searching && (
              <button
                type="button" onClick={() => { setQ(''); inputRef.current?.focus(); }}
                className="btn btn-icon absolute right-2 top-1/2 size-8 -translate-y-1/2" aria-label="Clear search"
              >
                <X size={16} aria-hidden />
              </button>
            )}
          </label>

          {/* Search results and suggestions share the space; each fades in when it takes over. */}
          {searching ? (
            <section key="search" className="panel fade-in" aria-label="Search results" aria-live="polite">
              {search.error ? (
                <ErrorMessage error={search.error} />
              ) : !search.results ? (
                <PeopleListSkeleton rows={3} label="Searching" />
              ) : search.results.length === 0 ? (
                <p className="py-8 text-center text-sm text-faint">Nobody with a public profile matches "{q.trim()}".</p>
              ) : (
                <PeopleList people={search.results} onFollowChange={searchFollowChanged} animate />
              )}
            </section>
          ) : (
            <Suggestions key="suggestions" login={user.login} onSearchFocus={() => inputRef.current?.focus()} />
          )}
        </div>

        <div className="space-y-3.5 lg:col-span-4">
          <InviteCard user={user} />
        </div>
      </div>
    </div>
  );
}

function Suggestions({ login, onSearchFocus }) {
  const list = useApi('/api/me/suggestions');
  const [dismissed, setDismissed] = useState(() => loadDismissed(login));
  const [leaving, setLeaving] = useState(() => new Set());
  const [follows, setFollows] = useState({}); // id -> following, for what you did on this page

  const people = useMemo(
    () => list.data?.filter((p) => !dismissed.has(p.id)).map((p) => ({ ...p, isFollowing: follows[p.id] ?? false })) ?? null,
    [list.data, dismissed, follows]
  );

  const dismiss = useCallback(
    (person) => {
      setLeaving((s) => new Set(s).add(person.id));
      setTimeout(() => {
        setDismissed((d) => {
          const next = new Set(d).add(person.id);
          saveDismissed(login, next);
          return next;
        });
        setLeaving((s) => {
          const next = new Set(s);
          next.delete(person.id);
          return next;
        });
      }, LEAVE_MS);
    },
    [login]
  );

  function resetDismissed() {
    setDismissed(new Set());
    saveDismissed(login, new Set());
  }

  const followed = people?.filter((p) => p.isFollowing).length ?? 0;
  return (
    <Card title="Suggested for you" meta={followed ? `${followed} followed` : null} className="fade-in">
      {list.error ? (
        <ErrorMessage error={list.error} onRetry={list.reload} />
      ) : !people ? (
        <PeopleListSkeleton rows={5} label="Loading suggestions" />
      ) : people.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-5 py-7 text-center">
          <p className="font-medium">No suggestions right now</p>
          <p className="mt-1 text-sm text-muted">
            Search for a friend by name, or send them your link.
            {dismissed.size > 0 && <> You hid {dismissed.size}.</>}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={onSearchFocus} className="btn btn-secondary"><Search size={15} aria-hidden /> Search</button>
            {dismissed.size > 0 && <button type="button" onClick={resetDismissed} className="btn btn-ghost">Show hidden</button>}
          </div>
        </div>
      ) : (
        <PeopleList
          people={people} leaving={leaving} animate
          onFollowChange={(p, following) => setFollows((f) => ({ ...f, [p.id]: following }))}
          onDismiss={dismiss}
        />
      )}
    </Card>
  );
}

// Your link, to send to friends: the phone's own share sheet where there is one, else copy.
function InviteCard({ user }) {
  const showToast = useToast();
  const url = `${window.location.origin}/u/${user.login}`;
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  async function share() {
    try {
      await navigator.share({ title: 'StreakSync', text: 'Follow my streak on StreakSync', url });
    } catch (e) {
      if (e?.name !== 'AbortError') copy();
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link copied', 'success');
    } catch {
      showToast('Could not copy. Select the link and copy it yourself.', 'error');
    }
  }

  return (
    <Card title="Invite friends">
      {user.publicProfile ? (
        <>
          <p className="text-sm text-muted">Streaks are easier together. Send your link; friends can follow you once they join.</p>
          <p className="num mt-4 flex h-10 items-center overflow-hidden rounded-xl bg-bg px-4 text-sm text-muted"><span className="truncate">{url}</span></p>
          <div className="mt-3 flex gap-2">
            {canShare && <button type="button" onClick={share} className="btn btn-primary flex-1"><Share2 size={15} aria-hidden /> Share</button>}
            <button type="button" onClick={copy} className={`btn ${canShare ? 'btn-secondary' : 'btn-primary flex-1'}`}><Copy size={15} aria-hidden /> Copy link</button>
          </div>
        </>
      ) : (
        <>
          <p className="flex items-start gap-2 text-sm text-muted">
            <Lock size={15} className="mt-0.5 shrink-0" aria-hidden />
            Your profile is private, so friends can't find or follow you. You can still follow them.
          </p>
          <Link to="/settings" className="btn btn-secondary mt-4">Make it public</Link>
        </>
      )}
    </Card>
  );
}
