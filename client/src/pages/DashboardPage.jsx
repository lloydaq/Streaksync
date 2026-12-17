import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Flame, CalendarCheck, GitCommitHorizontal, Download } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useQuery } from '../hooks/useQuery.js';
import { useApi } from '../hooks/useApi.js';
import { api } from '../lib/api.js';
import { formatLong, hourIn, todayIn } from '@shared/dates.js';
import StatCard from '../components/StatCard.jsx';
import ProgressRing from '../components/ProgressRing.jsx';
import TodayHabitList from '../components/TodayHabitList.jsx';
import YearHeatmap from '../components/heatmap/YearHeatmap.jsx';
import ActiveChallengeCard from '../components/ActiveChallengeCard.jsx';
import { Spinner, ErrorMessage } from '../components/ui/Feedback.jsx';

const DASHBOARD = `query dashboard {
  dashboard { today doneToday scheduledToday currentStreak longestStreak }
  challengeList(status: ACTIVE) { id title durationDays daysLeft participantCount myProgress }
}`;
const HEATMAP = `query heatmap($year: Int!) {
  heatmap(year: $year) { year activeDays daysSoFar days { date completed scheduled level githubCount } }
}`;

function greeting(hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

// The page owns the state (Module 3). Children get data and callbacks as props.
export default function DashboardPage() {
  const { user } = useAuth();
  const showToast = useToast();
  const today = todayIn(user.timezone);
  const thisYear = Number(today.slice(0, 4));
  const [params, setParams] = useSearchParams();
  const year = Number(params.get('year')) || thisYear;

  const habits = useApi('/api/habits');
  const dash = useQuery(DASHBOARD);
  const heat = useQuery(HEATMAP, { year });
  const [pendingId, setPendingId] = useState(null);

  // No optimistic updates: send the change, then reload what it affects.
  const refreshAll = () => Promise.all([habits.reload({ quiet: true }), dash.reload({ quiet: true }), heat.reload({ quiet: true })]);

  async function handleToggle(habit) {
    setPendingId(habit.id);
    try {
      await api(`/api/habits/${habit.id}/checkins/${today}`, { method: habit.doneToday ? 'DELETE' : 'PUT' });
      await refreshAll();
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setPendingId(null);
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

  async function handleCreated(habit) {
    showToast(`Added ${habit.title}`, 'success');
    await refreshAll();
  }

  const d = dash.data?.dashboard;
  const githubThisYear = heat.data?.heatmap.days.reduce((n, day) => n + day.githubCount, 0) ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">
            {greeting(hourIn(user.timezone))}, {(user.name || user.login).split(' ')[0]}
          </h1>
          <p className="text-sm text-muted">{formatLong(today)}</p>
        </div>
        {d && d.currentStreak > 0 && (
          <span className="flex items-center gap-2 rounded-full border border-warn/40 bg-warn/10 px-3 py-1 text-sm text-warn">
            <Flame size={16} aria-hidden /> {d.currentStreak} day streak
          </span>
        )}
      </header>

      {dash.error ? (
        <ErrorMessage error={dash.error} onRetry={dash.reload} />
      ) : !d ? (
        <Spinner />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Today" value={`${d.doneToday}/${d.scheduledToday}`} hint="habits done">
            <ProgressRing done={d.doneToday} total={d.scheduledToday} />
          </StatCard>
          <StatCard label="Current streak" value={`${d.currentStreak} days`} hint={`Longest: ${d.longestStreak} days`} icon={Flame} />
          <StatCard
            label="Active days" icon={CalendarCheck}
            value={heat.data ? `${heat.data.heatmap.activeDays}` : '...'}
            hint={heat.data ? `of ${heat.data.heatmap.daysSoFar} days in ${year}` : ''}
          />
          <StatCard label="GitHub contributions" value={githubThisYear} hint={`in ${year}`} icon={GitCommitHorizontal} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {habits.error ? (
            <ErrorMessage error={habits.error} onRetry={habits.reload} />
          ) : !habits.data ? (
            <Spinner label="Loading habits" />
          ) : (
            <TodayHabitList habits={habits.data} pendingId={pendingId} onToggle={handleToggle} onArchive={handleArchive} onCreated={handleCreated} />
          )}
        </div>
        <div className="space-y-6">
          <ActiveChallengeCard challenge={dash.data?.challengeList[0]} />
          <a href="/api/export/checkins.csv" className="flex items-center justify-center gap-2 rounded-xl border border-line bg-surface p-4 text-sm text-muted hover:text-fg">
            <Download size={16} aria-hidden /> Download my check-ins (CSV)
          </a>
        </div>
      </div>

      <YearHeatmap
        year={year} thisYear={thisYear} today={today} query={heat}
        onYearChange={(y) => setParams(y === thisYear ? {} : { year: String(y) })}
      />
    </div>
  );
}
