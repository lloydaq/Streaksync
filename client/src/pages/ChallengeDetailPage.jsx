import { Link, useParams } from 'react-router';
import { Check, Copy } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useQuery } from '../hooks/useQuery.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatShort } from '@shared/dates.js';
import Card from '../components/ui/Card.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import { ErrorMessage, EmptyState } from '../components/ui/Feedback.jsx';
import { ChallengeDetailSkeleton } from '../components/PageSkeletons.jsx';

const CHALLENGE = `query challenge($id: ID!) {
  challenge(id: $id) {
    id title description habitTitle startDate endDate durationDays status daysLeft isMember myProgress inviteCode
    owner { login }
    participants { progressDays doneToday user { id login name avatarUrl } }
  }
}`;

const STATUS_PILL = { ACTIVE: 'pill-positive', UPCOMING: 'pill-neutral', ENDED: 'pill-quiet' };
const STATUS_TEXT = { ACTIVE: 'Active', UPCOMING: 'Upcoming', ENDED: 'Ended' };

export default function ChallengeDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const showToast = useToast();
  const { data, error, loading, reload } = useQuery(CHALLENGE, { id });

  if (loading && !data) return <ChallengeDetailSkeleton />;
  if (error) return <ErrorMessage error={error} onRetry={reload} />;
  const c = data.challenge;
  if (!c) return <EmptyState title="Challenge not found"><Link to="/challenges" className="link">Back to challenges</Link></EmptyState>;

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(c.inviteCode);
      showToast('Invite code copied', 'success');
    } catch {
      showToast('Could not copy. Select the code and copy it yourself.', 'error');
    }
  }

  const doneToday = c.participants.filter((p) => p.doneToday).length;
  const elapsed = c.status === 'UPCOMING' ? 0 : c.durationDays - c.daysLeft;

  return (
    <div className="space-y-6">
      <header>
        <nav aria-label="Breadcrumb" className="mb-2 text-sm text-faint">
          <Link to="/challenges" className="hover:text-fg">Challenges</Link> <span aria-hidden>/</span>
        </nav>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{c.title}</h1>
          <span className={`pill ${STATUS_PILL[c.status]}`}>{STATUS_TEXT[c.status]}</span>
        </div>
        <p className="num mt-1 text-sm text-muted">
          {c.habitTitle}, every day · {formatShort(c.startDate)} to {formatShort(c.endDate)}
          {c.status === 'ACTIVE' && ` · ${c.daysLeft} ${c.daysLeft === 1 ? 'day' : 'days'} left`} · started by @{c.owner.login}
        </p>
        {c.description && <p className="mt-3 max-w-2xl text-sm">{c.description}</p>}
      </header>

      <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-12">
        <Card
          className="lg:col-span-8"
          title="Leaderboard"
          meta={c.status === 'ACTIVE' ? `${doneToday} of ${c.participants.length} done today` : `${c.participants.length} ${c.participants.length === 1 ? 'member' : 'members'}`}
        >
          <ol className="-mx-3">
            {c.participants.map((p, i) => {
              const me = p.user.id === user.id;
              const pct = c.durationDays ? Math.min(100, (p.progressDays / c.durationDays) * 100) : 0;
              return (
                <li key={p.user.id} className={`flex min-h-16 items-center gap-4 rounded-2xl px-3 py-2 ${me ? 'bg-surface-2' : ''}`}>
                  <span className="num w-5 text-right text-sm text-faint">{i + 1}</span>
                  <Avatar user={p.user} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {p.user.name || p.user.login}{me && <span className="font-normal text-faint"> (you)</span>}
                    </p>
                    <div className="mt-2 h-1 max-w-80 overflow-hidden rounded-full bg-raised" aria-hidden>
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <span className="hidden w-24 text-right text-xs sm:block">
                    {p.doneToday ? (
                      <span className="inline-flex items-center gap-1 text-accent"><Check size={14} aria-hidden /> Done today</span>
                    ) : (
                      <span className="text-faint">Not yet today</span>
                    )}
                  </span>
                  <span className="num w-16 text-right text-sm">
                    {p.progressDays}<span className="text-faint"> /{c.durationDays}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          {!c.isMember && <p className="mt-4 text-sm text-muted">Ask a member for the invite code to join.</p>}
        </Card>

        <div className="space-y-3.5 lg:col-span-4">
          {c.isMember && (
            <Card title="Your progress">
              <p className="num text-3xl leading-9">
                {c.myProgress ?? 0}<span className="ml-1.5 text-base text-faint">of {c.durationDays} days</span>
              </p>
              <div className="track mt-3" role="progressbar" aria-label="Your progress" aria-valuenow={c.myProgress ?? 0} aria-valuemin={0} aria-valuemax={c.durationDays}>
                <span style={{ width: `${c.durationDays ? Math.min(100, ((c.myProgress ?? 0) / c.durationDays) * 100) : 0}%` }} />
              </div>
              <p className="num mt-2 text-xs text-faint">
                {c.status === 'UPCOMING' ? `Starts ${formatShort(c.startDate)}` : c.status === 'ENDED' ? 'Challenge over' : `Day ${Math.max(1, Math.min(elapsed, c.durationDays))} of ${c.durationDays}`}
              </p>
            </Card>
          )}
          {c.isMember && c.inviteCode && (
            <Card title="Invite friends">
              <p className="mb-3 text-sm text-muted">Anyone with this code can join from the Challenges page.</p>
              <div className="flex items-center gap-2">
                <code className="num flex h-10 flex-1 items-center rounded-xl bg-bg px-4 font-mono text-base tracking-[0.2em]">{c.inviteCode}</code>
                <button onClick={copyCode} className="btn btn-secondary h-10"><Copy size={14} aria-hidden /> Copy</button>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
