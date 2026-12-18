import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Pencil, Archive } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApi } from '../hooks/useApi.js';
import { useQuery } from '../hooks/useQuery.js';
import { api } from '../lib/api.js';
import { formatLong, todayIn } from '@shared/dates.js';
import { scheduleText, streakUnit, DAY_NAMES, DAY_NAMES_LONG } from '../lib/habits.js';
import Card from '../components/ui/Card.jsx';
import Modal from '../components/ui/Modal.jsx';
import StatCard, { StatStrip } from '../components/StatCard.jsx';
import HabitForm from '../components/HabitForm.jsx';
import YearHeatmap from '../components/heatmap/YearHeatmap.jsx';
import { ErrorMessage, EmptyState } from '../components/ui/Feedback.jsx';
import { HabitDetailSkeleton } from '../components/PageSkeletons.jsx';

const HEATMAP = `query habitHeatmap($year: Int!, $habitId: ID!) {
  heatmap(year: $year, habitId: $habitId) { year activeDays daysSoFar frozenDays days { date completed scheduled level githubCount } }
}`;

const percent = (rate) => (rate === null || rate === undefined ? '–' : `${Math.round(rate * 100)}%`);

// One habit: its streaks, how often it gets done, which weekdays work best, and its year.
export default function HabitDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const showToast = useToast();
  const navigate = useNavigate();
  const today = todayIn(user.timezone);
  const thisYear = Number(today.slice(0, 4));
  const [params, setParams] = useSearchParams();
  const year = Number(params.get('year')) || thisYear;
  const [editing, setEditing] = useState(false);

  const habit = useApi(`/api/habits/${id}`);
  const heat = useQuery(HEATMAP, { year, habitId: id });

  if (habit.loading && !habit.data) return <HabitDetailSkeleton />;
  if (habit.error?.status === 404) {
    return <EmptyState title="Habit not found"><Link to="/" className="link">Back to today</Link></EmptyState>;
  }
  if (habit.error) return <ErrorMessage error={habit.error} onRetry={habit.reload} />;
  const h = habit.data;
  const isGithub = h.type === 'github';
  const isWeekly = h.schedule.kind === 'weekly';
  const archived = Boolean(h.archivedOn);

  async function handleArchive() {
    if (!window.confirm(`Archive "${h.title}"? Its history stays in the heatmap.`)) return;
    try {
      await api(`/api/habits/${h.id}`, { method: 'DELETE' });
      showToast(`Archived ${h.title}`);
      navigate('/');
    } catch (e) {
      showToast(e.message, 'error');
    }
  }

  // Weekday pattern: the share of expected days that were done, per weekday.
  const days = h.weekdays.map((w) => ({ ...w, rate: w.scheduled ? w.done / w.scheduled : null }));
  const ranked = days.filter((w) => w.scheduled >= 2).sort((a, b) => b.rate - a.rate);
  const best = !isWeekly && ranked.length > 1 && ranked[0].rate > ranked[ranked.length - 1].rate ? ranked[0] : null;

  return (
    <div className="space-y-3.5">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-4">
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-2 text-sm text-faint">
            <Link to="/" className="hover:text-fg">Today</Link> <span aria-hidden>/</span>
          </nav>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-semibold">{h.title}</h1>
            {archived && <span className="pill pill-quiet">Archived</span>}
            {isGithub && <span className="pill pill-quiet">Auto from GitHub</span>}
          </div>
          <p className="num mt-1 text-sm text-muted">
            {[h.description, scheduleText(h), `since ${formatLong(h.startDate)}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        {!isGithub && !archived && (
          <div className="flex items-center gap-2">
            <button onClick={handleArchive} className="btn btn-ghost"><Archive size={16} aria-hidden /> Archive</button>
            <button onClick={() => setEditing(true)} className="btn btn-primary"><Pencil size={16} aria-hidden /> Edit</button>
          </div>
        )}
      </header>

      <StatStrip>
        <StatCard label="Current streak" value={h.currentStreak.toLocaleString('en')} unit={streakUnit(h.currentStreak, h.streakUnit)}
          hint={isWeekly ? `${h.doneThisWeek} of ${h.schedule.timesPerWeek} done this week` : h.freezes > 0 ? `${h.freezes} streak ${h.freezes === 1 ? 'freeze' : 'freezes'} banked` : 'A freeze every 7 days in a row'} />
        <StatCard label="Longest streak" value={h.longestStreak.toLocaleString('en')} unit={streakUnit(h.longestStreak, h.streakUnit)} hint="Your best run with this habit" />
        <StatCard label="Completion" value={percent(h.completionRate)} hint={isWeekly ? 'Of whole weeks that hit the goal' : 'Of the days it was due'} />
        <StatCard label="Times done" value={h.totalDone.toLocaleString('en')} hint={h.doneToday ? 'Including today' : 'Not done today yet'} />
      </StatStrip>

      <div className="grid grid-cols-1 items-start gap-3.5 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
        <YearHeatmap
          title={`${year}`} year={year} thisYear={thisYear} today={today} query={heat}
          onYearChange={(y) => setParams(y === thisYear ? {} : { year: String(y) })}
        />

        <Card title="By weekday">
          <p className="-mt-2 mb-4 text-sm text-muted">
            {best ? <>Best on <span className="text-fg">{DAY_NAMES_LONG[best.day]}s</span>, {percent(best.rate)} done</> : isWeekly ? 'How often you tick on each weekday' : 'Share of due days done'}
          </p>
          <ol className="grid grid-cols-7 gap-2" aria-label="Share done on each weekday">
            {days.map((w) => {
              const share = isWeekly ? (h.totalDone ? w.done / Math.max(...days.map((x) => x.done), 1) : 0) : w.rate ?? 0;
              const label = !w.scheduled ? '–' : isWeekly ? `${w.done}` : percent(w.rate);
              return (
                <li key={w.day} className="flex flex-col items-center gap-2" aria-label={`${DAY_NAMES_LONG[w.day]}: ${isWeekly ? `${w.done} ticks` : w.scheduled ? `${w.done} of ${w.scheduled} done` : 'not due'}`}>
                  <div className="relative h-28 w-full max-w-10 overflow-hidden rounded-lg bg-raised" aria-hidden>
                    <span className={`absolute inset-x-0 bottom-0 rounded-lg ${best?.day === w.day ? 'bg-accent' : 'bg-heat-2'}`} style={{ height: `${share * 100}%` }} />
                  </div>
                  <span className="text-xs text-faint" aria-hidden>{DAY_NAMES[w.day]}</span>
                  <span className="num -mt-1.5 text-xs" aria-hidden>{label}</span>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>

      {editing && (
        <Modal title={`Edit ${h.title}`} onClose={() => setEditing(false)}>
          <HabitForm
            habit={h} lockSchedule={Boolean(h.challengeId)} onCancel={() => setEditing(false)}
            onSaved={() => {
              setEditing(false);
              showToast('Saved', 'success');
              habit.reload({ quiet: true });
              heat.reload({ quiet: true });
            }}
          />
        </Modal>
      )}
    </div>
  );
}
