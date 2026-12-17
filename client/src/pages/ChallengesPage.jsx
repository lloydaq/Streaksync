import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus, Trophy, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useQuery } from '../hooks/useQuery.js';
import { graphQLFetch } from '../lib/graphQLFetch.js';
import { todayIn, formatShort } from '@shared/dates.js';
import Card from '../components/ui/Card.jsx';
import ChallengeFormModal from '../components/ChallengeFormModal.jsx';
import { ProgressBar } from '../components/ActiveChallengeCard.jsx';
import { Spinner, ErrorMessage, EmptyState, FieldError } from '../components/ui/Feedback.jsx';

const LIST = `query challengeList($status: ChallengeStatus) {
  challengeList(status: $status) { id title habitTitle startDate endDate durationDays status daysLeft participantCount myProgress }
}`;
const JOIN = `mutation challengeJoin($inviteCode: String!) { challengeJoin(inviteCode: $inviteCode) { id } }`;

const FILTERS = [
  { value: null, label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'ENDED', label: 'Ended' },
];

export default function ChallengesPage() {
  const { user } = useAuth();
  const showToast = useToast();
  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [code, setCode] = useState('');
  const [joinError, setJoinError] = useState(null);
  const list = useQuery(LIST, { status });

  async function handleJoin(e) {
    e.preventDefault();
    setJoinError(null);
    try {
      const data = await graphQLFetch(JOIN, { inviteCode: code.trim() });
      showToast('You joined the challenge', 'success');
      navigate(`/challenges/${data.challengeJoin.id}`);
    } catch (err) {
      setJoinError(err.fields?.inviteCode ?? err.message);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Challenges</h1>
        <button onClick={() => setShowForm(true)} className="flex items-center gap-1 rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white hover:bg-accent-hover">
          <Plus size={16} aria-hidden /> New challenge
        </button>
      </header>

      <Card title="Join with an invite code" icon={Users}>
        <form onSubmit={handleJoin} className="flex flex-wrap gap-2">
          <label htmlFor="invite" className="sr-only">Invite code</label>
          <input
            id="invite" value={code} onChange={(e) => setCode(e.target.value)} placeholder="LEETCODE"
            className="flex-1 rounded-md border border-line bg-bg px-3 py-2 text-sm uppercase outline-none focus:border-link"
          />
          <button disabled={!code.trim()} className="rounded-md border border-line px-4 py-2 text-sm hover:bg-surface-2 disabled:opacity-50">Join</button>
        </form>
        <FieldError message={joinError} />
      </Card>

      <div className="flex gap-2" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button
            key={f.label} onClick={() => setStatus(f.value)} aria-pressed={status === f.value}
            className={`rounded-full border px-3 py-1 text-sm ${status === f.value ? 'border-link text-fg' : 'border-line text-muted hover:text-fg'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {list.loading && !list.data ? (
        <Spinner />
      ) : list.error ? (
        <ErrorMessage error={list.error} onRetry={list.reload} />
      ) : list.data.challengeList.length === 0 ? (
        <EmptyState title="No challenges here yet">Create one, or ask a friend for their invite code.</EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {list.data.challengeList.map((c) => (
            <li key={c.id}>
              <Link to={`/challenges/${c.id}`} className="block rounded-xl border border-line bg-surface p-5 hover:border-muted">
                <div className="flex items-start justify-between gap-2">
                  <p className="flex items-center gap-2 font-medium"><Trophy size={16} className="text-warn" aria-hidden /> {c.title}</p>
                  <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">{c.status.toLowerCase()}</span>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {c.habitTitle} · {formatShort(c.startDate)} to {formatShort(c.endDate)} · {c.participantCount} joined
                </p>
                <ProgressBar value={c.myProgress ?? 0} max={c.durationDays} />
              </Link>
            </li>
          ))}
        </ul>
      )}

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
