import { Link, useParams } from 'react-router';
import { ArrowLeft, Check, Copy, Trophy } from 'lucide-react';
import { useQuery } from '../hooks/useQuery.js';
import { useToast } from '../context/ToastContext.jsx';
import { formatShort } from '@shared/dates.js';
import Card from '../components/ui/Card.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import { ProgressBar } from '../components/ActiveChallengeCard.jsx';
import { Spinner, ErrorMessage, EmptyState } from '../components/ui/Feedback.jsx';

const CHALLENGE = `query challenge($id: ID!) {
  challenge(id: $id) {
    id title description habitTitle startDate endDate durationDays status daysLeft isMember myProgress inviteCode
    owner { login }
    participants { progressDays doneToday user { id login name avatarUrl } }
  }
}`;

export default function ChallengeDetailPage() {
  const { id } = useParams();
  const showToast = useToast();
  const { data, error, loading, reload } = useQuery(CHALLENGE, { id });

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorMessage error={error} onRetry={reload} />;
  const c = data.challenge;
  if (!c) return <EmptyState title="Challenge not found"><Link to="/challenges" className="text-link">Back to challenges</Link></EmptyState>;

  async function copyCode() {
    await navigator.clipboard.writeText(c.inviteCode);
    showToast('Invite code copied', 'success');
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/challenges" className="flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft size={16} aria-hidden /> Challenges</Link>
      <header>
        <h1 className="text-2xl font-semibold">{c.title}</h1>
        <p className="mt-1 text-sm text-muted">
          {c.habitTitle} every day · {formatShort(c.startDate)} to {formatShort(c.endDate)} · {c.status === 'ACTIVE' ? `${c.daysLeft} days left` : c.status.toLowerCase()} · started by @{c.owner.login}
        </p>
        {c.description && <p className="mt-3 text-sm">{c.description}</p>}
      </header>

      {c.isMember && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface p-4"><ProgressBar value={c.myProgress ?? 0} max={c.durationDays} /></div>
          {c.inviteCode && (
            <div className="flex items-center justify-between rounded-xl border border-line bg-surface p-4">
              <div>
                <p className="text-xs text-muted">Invite code</p>
                <p className="font-mono text-lg tracking-widest">{c.inviteCode}</p>
              </div>
              <button onClick={copyCode} className="flex items-center gap-1 rounded-md border border-line px-3 py-1.5 text-sm hover:bg-surface-2"><Copy size={14} aria-hidden /> Copy</button>
            </div>
          )}
        </div>
      )}

      <Card title="Leaderboard" icon={Trophy}>
        <ol className="space-y-2">
          {c.participants.map((p, i) => (
            <li key={p.user.id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-surface-2">
              <span className={`w-6 text-center font-semibold ${i === 0 ? 'text-warn' : 'text-muted'}`}>{i + 1}</span>
              <Avatar user={p.user} size={32} />
              <span className="flex-1 text-sm">{p.user.name || p.user.login}</span>
              {p.doneToday && <span className="flex items-center gap-1 text-xs text-link"><Check size={14} aria-hidden /> today</span>}
              <span className="text-sm font-medium">{p.progressDays}/{c.durationDays}</span>
            </li>
          ))}
        </ol>
        {!c.isMember && <p className="mt-3 text-sm text-muted">Ask a member for the invite code to join.</p>}
      </Card>
    </div>
  );
}
