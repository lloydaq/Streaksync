import { Link, useParams, useSearchParams } from 'react-router';
import { ChevronLeft, ChevronRight, Copy, Flame, Lock, Globe } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import AppLayout from '../layouts/AppLayout.jsx';
import Logo from '../components/ui/Logo.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Card from '../components/ui/Card.jsx';
import BadgeList from '../components/BadgeList.jsx';
import HeatmapGrid from '../components/heatmap/HeatmapGrid.jsx';
import HeatmapLegend from '../components/heatmap/HeatmapLegend.jsx';
import { ErrorMessage } from '../components/ui/Feedback.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';

const memberSince = (iso) => new Date(iso).toLocaleDateString('en', { month: 'long', year: 'numeric' });
const days = (n) => `${n === 1 ? 'day' : 'days'}`;

// /u/:login  Signed in, it sits in the app's sidebar layout like every other screen.
// Signed out (someone opened a shared link), it gets a plain top bar instead.
export default function ProfilePage() {
  const { user, loading } = useAuth();
  if (loading) return null; // the boot splash is still up
  if (user) {
    return (
      <AppLayout>
        <Profile />
      </AppLayout>
    );
  }
  return (
    <div className="min-h-screen bg-bg text-fg">
      <header className="border-b border-rule">
        <div className="mx-auto flex h-14 max-w-[1240px] items-center px-4 md:px-6">
          <Link to="/login" className="flex items-center gap-2 text-[15px] font-semibold"><Logo /> StreakSync</Link>
          <Link to="/login" className="btn btn-primary ml-auto">Start your own streak</Link>
        </div>
      </header>
      <main className="page-enter mx-auto max-w-[1240px] px-4 pb-16 pt-8 md:px-6">
        <Profile />
      </main>
    </div>
  );
}

function Profile() {
  const { login } = useParams();
  const { user } = useAuth();
  const showToast = useToast();
  const [params, setParams] = useSearchParams();
  const year = params.get('year');
  const profile = useApi(`/api/public/users/${encodeURIComponent(login)}${year ? `?year=${year}` : ''}`);
  const p = profile.data;

  if (profile.loading && !p) {
    return (
      <div role="status" aria-label="Loading profile" aria-busy="true">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
          <div className="flex min-w-0 items-center gap-4">
            <Skeleton className="size-16 shrink-0 rounded-full" />
            <div className="min-w-0 space-y-2.5"><Skeleton className="h-7 w-40" /><Skeleton className="h-4 w-60 max-w-full" /></div>
          </div>
          {user?.login === login && <Skeleton className="h-9 w-28 rounded-full" />}
        </div>
        <section className="panel">
          <div className="flex items-center gap-4">
            <Skeleton className="size-14 rounded-full" />
            <div><Skeleton className="h-9 w-14" /><Skeleton className="mt-2 h-3.5 w-20" /></div>
          </div>
          <div className="mt-6 space-y-3.5 border-t border-line pt-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex justify-between"><Skeleton className="h-3.5 w-28" /><Skeleton className="h-3.5 w-16" /></div>
            ))}
          </div>
        </section>
      </div>
    );
  }
  if (profile.error?.status === 404) {
    return (
      <div className="mx-auto max-w-sm py-20 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-surface text-faint"><Lock size={20} aria-hidden /></span>
        <h1 className="mt-5 text-xl font-semibold">Profile not available</h1>
        <p className="mt-2 text-sm text-muted">@{login} has not made their StreakSync profile public, or there is no one by that name.</p>
      </div>
    );
  }
  if (profile.error) return <ErrorMessage error={profile.error} onRetry={profile.reload} />;

  const thisYear = Number(p.today.slice(0, 4));
  const earned = p.badges.filter((b) => b.earned).length;
  const url = `${window.location.origin}/u/${p.login}`;
  const activePct = p.daysSoFar ? Math.round((p.activeDays / p.daysSoFar) * 100) : 0;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Link copied', 'success');
    } catch {
      showToast('Could not copy. Select the link and copy it yourself.', 'error');
    }
  }

  const header = (
    <header className="flex flex-wrap items-center justify-between gap-4 pb-6">
      <div className="flex min-w-0 items-center gap-4">
        <Avatar user={p} size={64} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-semibold md:text-2xl">{p.name || p.login}</h1>
            {p.isOwner && (
              <span className={`pill ${p.publicProfile ? 'pill-positive' : 'pill-quiet'}`}>
                {p.publicProfile ? <Globe size={11} aria-hidden /> : <Lock size={11} aria-hidden />}
                {p.publicProfile ? 'Public' : 'Only you'}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-sm text-muted">@{p.login} · on StreakSync since {memberSince(p.memberSince)}</p>
        </div>
      </div>
      {p.isOwner && p.publicProfile && (
        <button onClick={copyLink} className="btn btn-primary"><Copy size={15} aria-hidden /> Copy link</button>
      )}
    </header>
  );

  const streakCard = (
    <section className="panel" aria-label="Streak">
      <div className="flex items-center gap-4">
        <span className="grid size-14 place-items-center rounded-full bg-surface-2">
          <Flame size={24} className={p.currentStreak ? 'text-accent' : 'text-faint'} aria-hidden />
        </span>
        <div>
          <p className="num text-4xl font-semibold leading-none tracking-tight">{p.currentStreak.toLocaleString('en')}</p>
          <p className="mt-1 text-sm text-faint">{days(p.currentStreak)} in a row</p>
        </div>
      </div>
      <dl className="mt-6 space-y-2.5 border-t border-line pt-4 text-sm">
        {[
          ['Longest streak', `${p.longestStreak.toLocaleString('en')} ${days(p.longestStreak)}`],
          [`Active days in ${p.year}`, `${p.activeDays.toLocaleString('en')} of ${p.daysSoFar}`],
          ['Active share', `${activePct}%`],
          ['Badges', `${earned} of ${p.badges.length}`],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="num">{v}</dd></div>
        ))}
      </dl>
    </section>
  );

  const shareCard = p.isOwner ? (
    <Card title="Sharing">
      {p.publicProfile ? (
        <>
          <p className="text-sm text-muted">Anyone with this link can see this page. Habit names stay private.</p>
          <p className="num mt-4 flex h-10 items-center overflow-hidden rounded-xl bg-bg px-4 text-sm text-muted"><span className="truncate">{url}</span></p>
          <Link to="/settings" className="btn btn-ghost -ml-3 mt-3">Change in Settings</Link>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">Only you can see this page right now. Make it public to share your streak and heatmap.</p>
          <Link to="/settings" className="btn btn-secondary mt-4">Make it public</Link>
        </>
      )}
    </Card>
  ) : !user ? (
    <Card title="Build your own streak">
      <p className="text-sm text-muted">Tick habits each day, watch your year turn green, and race friends through challenges.</p>
      <Link to="/login" className="btn btn-primary mt-4">Get started</Link>
    </Card>
  ) : null;

  const heatCard = (
    <Card
      title={`${p.year}`}
      meta={`Active on ${p.activeDays} of ${p.daysSoFar} days`}
      action={
        <div className="-mr-2 flex items-center" role="group" aria-label="Choose year">
          <button onClick={() => setParams({ year: String(p.year - 1) })} className="btn btn-icon" aria-label={`Show ${p.year - 1}`}><ChevronLeft size={18} /></button>
          <span className="num w-12 text-center text-sm font-medium" aria-live="polite">{p.year}</span>
          <button onClick={() => setParams(p.year + 1 >= thisYear ? {} : { year: String(p.year + 1) })} disabled={p.year >= thisYear} className="btn btn-icon" aria-label={`Show ${p.year + 1}`}><ChevronRight size={18} /></button>
        </div>
      }
    >
      <HeatmapGrid heatmap={{ year: p.year, activeDays: p.activeDays, daysSoFar: p.daysSoFar, days: p.days }} today={p.today} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-faint">Each square is one day. Greener means more habits done.</p>
        <HeatmapLegend />
      </div>
    </Card>
  );

  const badgeCard = (
    <Card title="Badges" meta={`${earned} earned`}>
      <BadgeList badges={p.badges} />
    </Card>
  );

  return (
    <div>
      {header}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5 xl:order-2">
          {streakCard}
          <div className="hidden xl:block">{shareCard}</div>
        </div>
        <div className="min-w-0 space-y-5 xl:order-1">
          {heatCard}
          {badgeCard}
          <div className="xl:hidden">{shareCard}</div>
        </div>
      </div>
    </div>
  );
}
