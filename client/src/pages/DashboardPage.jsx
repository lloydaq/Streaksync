import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Plus, Download } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useStats } from '../context/StatsContext.jsx';
import { useQuery } from '../hooks/useQuery.js';
import { useApi } from '../hooks/useApi.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { api } from '../lib/api.js';
import { burstFrom, tapFeedback } from '../lib/celebrate.js';
import { isTyping } from '../lib/keys.js';
import { formatLong, todayIn } from '@shared/dates.js';
import TodayHabitList from '../components/TodayHabitList.jsx';
import YearHeatmap from '../components/heatmap/YearHeatmap.jsx';
import ActiveChallengeCard from '../components/ActiveChallengeCard.jsx';
import WeekCard from '../components/WeekCard.jsx';
import { TodayPanel, StreakPanel, NextBadgeCard, TodayPanelSkeleton } from '../components/TodayPanels.jsx';
import { ErrorMessage } from '../components/ui/Feedback.jsx';
import { PanelSkeleton, Skeleton } from '../components/ui/Skeleton.jsx';
import FollowingCard from '../components/FollowingCard.jsx';

const HEATMAP = `query heatmap($year: Int!) {
  heatmap(year: $year) { year activeDays daysSoFar frozenDays days { date completed scheduled level githubCount } }
}`;

const plural = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;

// The one line under the title: what is left today, and whether the streak is safe.
// A day counts toward the streak once any habit is ticked; a banked freeze covers one missed day.
function statusLine(done, due, d) {
  if (due === 0) return 'Nothing is due today.';
  if (done >= due) return `All ${due} done today. Your streak is ${plural(d.currentStreak, 'day')}.`;
  const left = due - done;
  if (done > 0) return `${plural(left, 'habit')} left today. Your ${d.currentStreak}-day streak is safe.`;
  if (d.currentStreak > 0 && d.freezes > 0) return `Nothing ticked yet. Tick one habit to grow your ${d.currentStreak}-day streak; a freeze covers today if you miss it.`;
  if (d.currentStreak > 0) return `Nothing ticked yet. Tick one habit to keep your ${d.currentStreak}-day streak.`;
  return 'Tick one habit today to start a streak.';
}

// The page owns the state (Module 3). Children get data and callbacks as props.
export default function DashboardPage() {
  const { user } = useAuth();
  const showToast = useToast();
  const stats = useStats();
  const today = todayIn(user.timezone);
  const thisYear = Number(today.slice(0, 4));
  const [params, setParams] = useSearchParams();
  const year = Number(params.get('year')) || thisYear;
  const wide = useMediaQuery('(min-width: 1280px)');
  const medium = useMediaQuery('(min-width: 768px)');

  const habits = useApi('/api/habits');
  const badges = useApi('/api/me/badges');
  const heat = useQuery(HEATMAP, { year });
  const [adding, setAdding] = useState(false);
  // Ticks show at once; the server catches up behind them. id -> the doneToday value we expect.
  const [optimistic, setOptimistic] = useState({});
  const inFlight = useRef(new Set());

  const refreshAll = () =>
    Promise.all([habits.reload({ quiet: true }), stats.reload({ quiet: true }), heat.reload({ quiet: true }), badges.reload({ quiet: true })]);

  const list = habits.data?.map((h) => (h.id in optimistic ? { ...h, doneToday: optimistic[h.id] } : h)) ?? null;
  const due = list?.filter((h) => h.scheduledToday) ?? [];
  const doneCount = due.filter((h) => h.doneToday).length;

  async function handleToggle(habit, fromEl) {
    if (habit.type === 'github' || inFlight.current.has(habit.id)) return;
    const next = !habit.doneToday;
    inFlight.current.add(habit.id);
    setOptimistic((o) => ({ ...o, [habit.id]: next }));
    if (next) {
      tapFeedback();
      // Finishing the day: a burst of heatmap squares from the tick.
      if (habit.scheduledToday && doneCount + 1 === due.length) {
        if (fromEl) {
          const r = fromEl.getBoundingClientRect();
          burstFrom(r.left + r.width / 2, r.top + r.height / 2);
        }
        showToast(`All ${due.length} done today. Nice work.`, 'success');
      }
    }
    try {
      await api(`/api/habits/${habit.id}/checkins/${today}`, { method: next ? 'PUT' : 'DELETE' });
      await refreshAll();
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      inFlight.current.delete(habit.id);
      setOptimistic((o) => {
        const rest = { ...o };
        delete rest[habit.id];
        return rest;
      });
    }
  }

  async function handleArchive(habit) {
    if (!window.confirm(`Archive "${habit.title}"? Its history stays in the heatmap.`)) return;
    try {
      await api(`/api/habits/${habit.id}`, { method: 'DELETE' });
      showToast(`Archived ${habit.title}`);
      await refreshAll();
    } catch (e) {
      showToast(e.message, 'error');
    }
  }

  async function handleReorder(ids) {
    try {
      await api('/api/habits/order', { method: 'PUT', body: { ids } });
      await habits.reload({ quiet: true });
    } catch (e) {
      showToast(e.message, 'error');
      throw e;
    }
  }

  async function handleCreated(habit) {
    setAdding(false);
    showToast(`Added ${habit.title}`, 'success');
    await refreshAll();
  }

  // Shortcuts on this screen: N for a new habit, 1-9 to tick the habit in that place.
  // The refs let one listener always see the latest list without re-subscribing.
  const listRef = useRef(list);
  const toggleRef = useRef(handleToggle);
  useEffect(() => {
    listRef.current = list;
    toggleRef.current = handleToggle;
  });
  useEffect(() => {
    function onKey(e) {
      if (isTyping(e) || document.querySelector('[role="dialog"]')) return;
      if (e.key === 'n') {
        e.preventDefault();
        setAdding(true);
      } else if (/^[1-9]$/.test(e.key)) {
        const h = listRef.current?.[Number(e.key) - 1];
        if (h) toggleRef.current(h, document.querySelector(`[data-habit="${h.id}"] input[type="checkbox"]`));
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const d = stats.data?.dashboard;
  const hm = heat.data?.heatmap;
  const githubThisYear = hm?.days.reduce((n, day) => n + day.githubCount, 0);
  const challenge = stats.data?.challengeList[0];

  // ---- the blocks, placed by the layout below ----
  const habitsBlock = habits.error ? (
    <ErrorMessage error={habits.error} onRetry={habits.reload} />
  ) : !list ? (
    <PanelSkeleton rows={5} label="Loading habits" />
  ) : (
    <TodayHabitList
      habits={list} adding={adding} onOpenForm={() => setAdding(true)} onCloseForm={() => setAdding(false)}
      onToggle={handleToggle} onArchive={handleArchive} onCreated={handleCreated} onReorder={handleReorder}
    />
  );
  const todayBlock = list && d ? (
    <TodayPanel done={doneCount} due={due.length} streak={d.currentStreak} freezes={d.freezes} compact={!medium} />
  ) : (
    <TodayPanelSkeleton compact={!medium} />
  );
  const streakBlock = stats.error ? (
    <ErrorMessage error={stats.error} onRetry={stats.reload} />
  ) : (
    <StreakPanel d={d} year={year} activeDays={hm?.activeDays} daysSoFar={hm?.daysSoFar} github={githubThisYear} isDemo={user.isDemo} />
  );
  const challengeBlock = stats.data ? <ActiveChallengeCard challenge={challenge} myId={user.id} /> : <PanelSkeleton rows={2} label="Loading challenge" />;
  const weekBlock = hm && year === thisYear ? <WeekCard days={hm.days} today={today} /> : null;
  const followingBlock = <FollowingCard />;
  const badgeBlock = <NextBadgeCard badges={badges.data} profileHref={`/u/${user.login}`} />;
  const heatBlock = (
    <YearHeatmap
      year={year} thisYear={thisYear} today={today} query={heat}
      onYearChange={(y) => setParams(y === thisYear ? {} : { year: String(y) })}
    />
  );

  return (
    <div>
      {/* Stacked on a phone, side by side from sm up, whether or not the data is in, so the
          header never re-flows when the status line arrives. */}
      <header className="flex flex-col items-start gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 sm:flex-1">
          <h1 className="text-xl font-semibold md:text-2xl">Today</h1>
          <p className="mt-1 min-h-10 max-w-2xl text-sm text-muted sm:min-h-5">
            <span className="text-faint">{formatLong(today)} · </span>
            {d && list ? statusLine(doneCount, due.length, d) : <span className="inline-block w-52 max-w-[60%] align-middle"><Skeleton className="h-3.5" /></span>}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <a href="/api/export/checkins.csv" className="btn btn-ghost" download>
            <Download size={16} aria-hidden /> <span className="hidden sm:inline">Export CSV</span><span className="sm:hidden">CSV</span>
          </a>
          <button onClick={() => setAdding(true)} disabled={adding} className="btn btn-primary" title="New habit (N)">
            <Plus size={16} aria-hidden /> New habit
          </button>
        </div>
      </header>

      {wide ? (
        // Computer: the work on the left, today's picture in a column on the right.
        <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-5">
            {habitsBlock}
            {heatBlock}
            {weekBlock}
          </div>
          <div className="space-y-5">
            {todayBlock}
            {streakBlock}
            {followingBlock}
            {challengeBlock}
            {badgeBlock}
          </div>
        </div>
      ) : medium ? (
        // Tablet and small laptops: pairs side by side, the list and the year at full width.
        <div className="space-y-4">
          <div className="grid grid-cols-2 items-start gap-4">{todayBlock}{challengeBlock}</div>
          {habitsBlock}
          <div className="grid grid-cols-2 items-start gap-4">
            <div className="space-y-4">{streakBlock}{followingBlock}</div>
            <div className="space-y-4">{weekBlock}{badgeBlock}</div>
          </div>
          {heatBlock}
        </div>
      ) : (
        // Phone: progress and streak first, then the list to tick, then everything else.
        <div className="space-y-3">
          {todayBlock}
          {habitsBlock}
          {followingBlock}
          {challengeBlock}
          {weekBlock}
          {streakBlock}
          {badgeBlock}
          {heatBlock}
        </div>
      )}
    </div>
  );
}
