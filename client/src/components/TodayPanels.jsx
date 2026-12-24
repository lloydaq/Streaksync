import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Flame, Snowflake, Trophy } from 'lucide-react';
import Card from './ui/Card.jsx';
import { Skeleton } from './ui/Skeleton.jsx';
import ProgressRing from './ProgressRing.jsx';

// Re-runs a short CSS animation whenever value changes, so a new number is noticed.
export function Animated({ value, className = 'nudge', children }) {
  const ref = useRef(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = ref.current;
    if (!el) return;
    el.classList.remove(className);
    void el.offsetWidth; // restart the animation
    el.classList.add(className);
  }, [value, className]);
  return <span ref={ref} className="inline-block">{children ?? value}</span>;
}

// Today's progress as a ring, with what is left in words. compact: the phone version,
// which also carries the streak so the first screen answers both questions.
export function TodayPanelSkeleton({ compact = false }) {
  const ring = compact ? 'size-[76px]' : 'size-[112px]';
  return (
    <section className={`panel flex items-center gap-5 ${compact ? 'p-4' : ''}`} role="status" aria-label="Loading today">
      <span className={`${ring} grid shrink-0 place-items-center rounded-full border-[6px] border-surface-2`}>
        <Skeleton className="h-5 w-8" />
      </span>
      <div className="min-w-0 flex-1">
        <Skeleton className="h-3.5 w-12" />
        <Skeleton className={`mt-2 ${compact ? 'h-4' : 'h-5'} w-32`} />
        <Skeleton className="mt-2.5 h-3.5 w-40 max-w-full" />
      </div>
    </section>
  );
}

export function TodayPanel({ done, due, streak, freezes, compact = false }) {
  const left = Math.max(due - done, 0);
  const allDone = due > 0 && left === 0;
  const line = due === 0 ? 'Nothing is due today' : allDone ? 'All done for today' : `${left} still to tick`;
  return (
    <section className={`panel flex items-center gap-5 ${compact ? 'p-4' : ''}`} aria-label="Today's progress">
      <ProgressRing done={done} total={due} size={compact ? 76 : 112} stroke={compact ? 6 : 8}>
        <span className="num">
          <Animated value={done}><span className={compact ? 'text-xl font-semibold' : 'text-3xl font-semibold'}>{done}</span></Animated>
          <span className="text-sm text-faint">/{due}</span>
        </span>
      </ProgressRing>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">Today</p>
        <p className={`font-semibold ${compact ? 'text-base' : 'text-lg'} ${allDone ? 'text-accent' : ''}`}>{line}</p>
        {compact ? (
          <p className="num mt-1 flex items-center gap-1.5 text-sm text-muted">
            <Flame size={14} className={streak ? 'text-accent' : 'text-faint'} aria-hidden /> {streak}-day streak
            {freezes > 0 && <span className="text-faint">· {freezes} {freezes === 1 ? 'freeze' : 'freezes'}</span>}
          </p>
        ) : (
          <p className="mt-1 text-xs text-faint">{allDone ? 'Your streak grows tonight.' : 'Any one tick keeps the streak alive.'}</p>
        )}
      </div>
    </section>
  );
}

// The streak as the lead figure, with the numbers that explain it underneath.
export function StreakPanel({ d, activeDays, daysSoFar, year, github, isDemo }) {
  const rows = [
    ['Longest streak', d ? `${d.longestStreak.toLocaleString('en')} days` : null],
    [`Active days in ${year}`, activeDays !== undefined ? `${activeDays.toLocaleString('en')} of ${daysSoFar}` : null],
    [`GitHub contributions in ${year}`, github !== undefined ? github.toLocaleString('en') : null],
  ];
  return (
    <Card title="Streak" meta={isDemo ? 'Demo data' : null}>
      <div className="flex items-end gap-3">
        <p className="num text-4xl font-semibold leading-none tracking-tight">
          {d ? <Animated value={d.currentStreak}>{d.currentStreak.toLocaleString('en')}</Animated> : <Skeleton className="h-9 w-14" />}
        </p>
        <p className="pb-0.5 text-sm text-faint">{d?.currentStreak === 1 ? 'day' : 'days'} in a row</p>
      </div>
      {!d && (
        <div className="mt-4 flex items-center gap-2" role="status" aria-label="Loading streak">
          <Skeleton className="size-7" /><Skeleton className="size-7" /><Skeleton className="h-3.5 w-28" />
        </div>
      )}
      {d && (
        <div className="mt-4 flex items-center gap-2 text-sm" aria-label={`${d.freezes} of 2 streak freezes banked`}>
          {[0, 1].map((i) => (
            <span key={i} className={`grid size-7 place-items-center rounded-lg ${i < d.freezes ? 'bg-surface-2 text-fg' : 'bg-surface-2/50 text-raised'}`} aria-hidden>
              <Snowflake size={14} />
            </span>
          ))}
          <span className="text-muted">{d.freezes ? `${d.freezes} ${d.freezes === 1 ? 'freeze' : 'freezes'} banked` : 'Earn a freeze every 7 days in a row'}</span>
        </div>
      )}
      <dl className="mt-5 space-y-2.5 border-t border-line pt-4 text-sm">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-muted">{k}</dt>
            <dd className="num text-right">{v ?? <Skeleton className="mt-0.5 h-4 w-16" />}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

// The next badge to earn, with a track at the true ratio.
export function NextBadgeCard({ badges, profileHref }) {
  if (!badges) return null;
  const next = badges.find((b) => !b.earned && b.id.startsWith('streak'));
  const earned = badges.filter((b) => b.earned).length;
  return (
    <Card title="Badges" meta={`${earned} of ${badges.length} earned`} action={<Link to={profileHref} className="btn btn-ghost -mr-3">View all</Link>}>
      {next ? (
        <div className="flex items-center gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-raised text-faint"><Trophy size={18} aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Next: {next.title}</p>
            <div className="mt-2 flex items-center gap-2">
              <div className="track h-1.5 flex-1" aria-hidden><span style={{ width: `${(next.progress / next.goal) * 100}%` }} /></div>
              <span className="num text-xs text-faint">{next.progress}/{next.goal}</span>
            </div>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted">Every streak badge earned. Finish a challenge for the last one.</p>
      )}
      <div className="mt-4 flex gap-2" aria-hidden>
        {badges.map((b) => (
          <span key={b.id} title={b.title} className={`grid size-8 place-items-center rounded-full ${b.earned ? 'bg-accent text-on-accent' : 'bg-surface-2 text-raised'}`}>
            {b.id.startsWith('streak') ? <Flame size={14} /> : <Trophy size={14} />}
          </span>
        ))}
      </div>
    </Card>
  );
}
