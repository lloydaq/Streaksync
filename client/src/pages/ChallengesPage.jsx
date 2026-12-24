import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useQuery } from '../hooks/useQuery.js';
import { graphQLFetch } from '../lib/graphQLFetch.js';
import { todayIn, formatShort } from '@shared/dates.js';
import ChallengeFormModal from '../components/ChallengeFormModal.jsx';
import { ErrorMessage, EmptyState, FieldError } from '../components/ui/Feedback.jsx';
import { ChallengeListSkeleton } from '../components/PageSkeletons.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';

// One query for every challenge you are in; the tabs filter it here, so each tab's count is
// always computed from the same rows the list shows.
const LIST = `query challengeList {
  challengeList { id title habitTitle startDate endDate durationDays status daysLeft participantCount myProgress }
}`;
const JOIN = `mutation challengeJoin($inviteCode: String!) { challengeJoin(inviteCode: $inviteCode) { id } }`;

const TABS = [
  { value: null, label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'ENDED', label: 'Ended' },
];
const STATUS_PILL = { ACTIVE: 'pill-positive', UPCOMING: 'pill-neutral', ENDED: 'pill-quiet' };
const STATUS_TEXT = { ACTIVE: 'Active', UPCOMING: 'Upcoming', ENDED: 'Ended' };

function whenText(c) {
  if (c.status === 'ACTIVE') return `${c.daysLeft} ${c.daysLeft === 1 ? 'day' : 'days'} left`;
  if (c.status === 'UPCOMING') return `Starts ${formatShort(c.startDate)}`;
  return `Ended ${formatShort(c.endDate)}`;
}

export default function ChallengesPage() {
  const { user } = useAuth();
  const showToast = useToast();
  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [code, setCode] = useState('');
  const [joinError, setJoinError] = useState(null);
  const [joining, setJoining] = useState(false);
  const list = useQuery(LIST);

  async function handleJoin(e) {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);
    try {
      const data = await graphQLFetch(JOIN, { inviteCode: code.trim() });
      showToast('You joined the challenge', 'success');
      navigate(`/challenges/${data.challengeJoin.id}`);
    } catch (err) {
      setJoinError(err.fields?.inviteCode ?? err.message);
    } finally {
      setJoining(false);
    }
  }

  const all = list.data?.challengeList ?? [];
  const count = (s) => (s ? all.filter((c) => c.status === s).length : all.length);
  const rows = status ? all.filter((c) => c.status === status) : all;
  const active = count('ACTIVE');

  return (
    <div className="space-y-6">
      <header className="flex flex-col items-start gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 sm:flex-1">
          <h1 className="text-xl font-semibold">Challenges</h1>
          <p className="mt-1 min-h-5 text-sm text-muted">
            {list.data
              ? all.length === 0
                ? 'Race friends on one daily habit for 7 to 100 days.'
                : `You're in ${all.length} ${all.length === 1 ? 'challenge' : 'challenges'}, ${active} active right now.`
              : <span className="inline-block w-64 max-w-[80%] align-middle"><Skeleton className="h-3.5" /></span>}
          </p>
        </div>
        <button onClick={() => setShowForm(true)} className="btn btn-primary shrink-0">
          <Plus size={16} aria-hidden /> New challenge
        </button>
      </header>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
        <aside className="space-y-5 xl:order-2" aria-label="Join and how it works">
          <section className="panel" aria-labelledby="join-title">
            <h2 id="join-title" className="text-base font-semibold">Join with a code</h2>
            <p className="mt-1 text-sm text-muted">A friend can find the code on their challenge page.</p>
            <form onSubmit={handleJoin} className="mt-4 flex gap-2" noValidate>
              <label htmlFor="invite" className="sr-only">Invite code</label>
              <input
                id="invite" value={code} onChange={(e) => setCode(e.target.value)} placeholder="LEETCODE"
                aria-invalid={Boolean(joinError)} aria-describedby="invite-error" autoComplete="off" spellCheck={false}
                className="field min-w-0 flex-1 font-mono uppercase tracking-[0.15em] placeholder:tracking-[0.15em]"
              />
              <button disabled={!code.trim() || joining} className="btn btn-secondary h-10">{joining ? 'Joining...' : 'Join'}</button>
            </form>
            <FieldError id="invite-error" message={joinError} />
          </section>
          <section className="panel hidden xl:block" aria-labelledby="how-title">
            <h2 id="how-title" className="text-base font-semibold">How challenges work</h2>
            <ul className="mt-4 space-y-4 text-sm">
              {[
                ['One habit, every day', 'Everyone does the same daily habit for 7 to 100 days.'],
                ['Your own tick counts', 'Joining adds the habit to your Today list. Tick it there.'],
                ['A live leaderboard', 'Days done inside the dates decide the order.'],
              ].map(([t, d]) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-accent" aria-hidden />
                  <div><p className="font-medium">{t}</p><p className="mt-0.5 text-muted">{d}</p></div>
                </li>
              ))}
            </ul>
          </section>
        </aside>
        <div className="@container min-w-0 space-y-5 xl:order-1">
        <div className="flex gap-6 border-b border-line" role="tablist" aria-label="Filter by status">
          {TABS.map((t) => {
            const on = status === t.value;
            return (
              <button
                key={t.label} role="tab" aria-selected={on} onClick={() => setStatus(t.value)}
                className={`-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition-colors ${on ? 'border-fg text-fg' : 'border-transparent text-nav hover:text-fg'}`}
              >
                {t.label}
                {list.data && <span className="num text-faint">{count(t.value)}</span>}
              </button>
            );
          })}
        </div>

        {list.loading && !list.data ? (
          <ChallengeListSkeleton />
        ) : list.error ? (
          <ErrorMessage error={list.error} onRetry={list.reload} />
        ) : rows.length === 0 ? (
          <EmptyState title={status ? `No ${STATUS_TEXT[status].toLowerCase()} challenges` : 'No challenges yet'}>
            Create one, or ask a friend for their invite code.
          </EmptyState>
        ) : (
          <div className="panel p-2">
            <div className="hidden grid-cols-[minmax(0,1fr)_130px_70px_160px_90px_16px] gap-5 px-4 pb-2 pt-3 text-xs text-faint @3xl:grid" aria-hidden>
              <span>Challenge</span><span>Dates</span><span className="text-right">Members</span><span>Your progress</span><span>Status</span><span />
            </div>
            <ul>
              {rows.map((c) => {
                const pct = c.durationDays ? Math.min(100, ((c.myProgress ?? 0) / c.durationDays) * 100) : 0;
                return (
                  <li key={c.id}>
                    <Link
                      to={`/challenges/${c.id}`}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-4 transition-colors hover:bg-surface-2 @3xl:grid-cols-[minmax(0,1fr)_130px_70px_160px_90px_16px] @3xl:gap-5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c.title}</p>
                        <p className="truncate text-xs text-faint">{c.habitTitle}</p>
                      </div>
                      <div className="num hidden text-sm @3xl:block">
                        <p>{formatShort(c.startDate)} – {formatShort(c.endDate)}</p>
                        <p className="text-xs text-faint">{whenText(c)}</p>
                      </div>
                      <p className="num hidden text-right text-sm @3xl:block">{c.participantCount}</p>
                      <div className="col-span-2 row-start-2 @3xl:col-span-1 @3xl:row-start-auto">
                        <div className="num mb-1.5 flex justify-between text-xs text-faint">
                          <span className="@3xl:hidden">{whenText(c)} · {c.participantCount} {c.participantCount === 1 ? 'member' : 'members'}</span>
                          <span className="ml-auto"><span className="text-fg">{c.myProgress ?? 0}</span> of {c.durationDays} days</span>
                        </div>
                        <div className="track" role="progressbar" aria-label={`Your progress in ${c.title}`} aria-valuenow={c.myProgress ?? 0} aria-valuemin={0} aria-valuemax={c.durationDays}>
                          <span style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <span className={`pill ${STATUS_PILL[c.status]} justify-self-end @3xl:justify-self-start`}>{STATUS_TEXT[c.status]}</span>
                      <ChevronRight size={16} className="hidden text-faint @3xl:block" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        </div>
      </div>

      {showForm && (
        <ChallengeFormModal
          today={todayIn(user.timezone)}
          onClose={() => setShowForm(false)}
          onCreated={(c) => {
            showToast(`Created ${c.title}`, 'success');
            navigate(`/challenges/${c.id}`);
          }}
        />
      )}
    </div>
  );
}
