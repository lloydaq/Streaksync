import { Link } from 'react-router';
import Card from './ui/Card.jsx';
import { EmptyState } from './ui/Feedback.jsx';

const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;

// Where you stand on the leaderboard, in one line. participants come sorted by progress.
function standing(challenge, myId) {
  const list = challenge.participants ?? [];
  const i = list.findIndex((p) => p.user.id === myId);
  if (i < 0 || list.length < 2) return null;
  if (i === 0) {
    const next = list[1];
    return `You're 1st of ${list.length}. ${next.user.name || next.user.login} has ${next.progressDays} ${next.progressDays === 1 ? 'day' : 'days'}.`;
  }
  const leader = list[0];
  return `You're ${ordinal(i + 1)} of ${list.length}. ${leader.user.name || leader.user.login} leads with ${leader.progressDays} ${leader.progressDays === 1 ? 'day' : 'days'}.`;
}

// The challenge you are in right now, and where you stand in it.
export default function ActiveChallengeCard({ challenge, myId }) {
  const line = challenge && standing(challenge, myId);
  return (
    <Card title="Challenge" action={<Link to="/challenges" className="btn btn-ghost -mr-3">View all</Link>}>
      {!challenge ? (
        <EmptyState title="No active challenge">
          <Link to="/challenges" className="link">Start one or join with a code</Link>
        </EmptyState>
      ) : (
        <>
          <Link to={`/challenges/${challenge.id}`} className="-m-2 block rounded-2xl p-2 transition-colors hover:bg-surface-2">
            <p className="font-medium">{challenge.title}</p>
            <p className="num mt-0.5 text-xs text-faint">
              {challenge.daysLeft} {challenge.daysLeft === 1 ? 'day' : 'days'} left · {challenge.participantCount} {challenge.participantCount === 1 ? 'member' : 'members'}
            </p>
            <ProgressBar value={challenge.myProgress ?? 0} max={challenge.durationDays} />
          </Link>
          {line && <p className="num mt-4 border-t border-line pt-4 text-sm text-muted">{line}</p>}
        </>
      )}
    </Card>
  );
}

// A track as long as the challenge; the filled part is the true share of days done.
export function ProgressBar({ value, max, label = 'Your progress' }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="mt-3">
      <div className="num mb-1.5 flex justify-between text-xs text-faint">
        <span>{label}</span>
        <span><span className="text-fg">{value}</span> of {max} days</span>
      </div>
      <div className="track" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
