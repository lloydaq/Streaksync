import { Link } from 'react-router';
import { Trophy, Users } from 'lucide-react';
import Card from './ui/Card.jsx';
import { EmptyState } from './ui/Feedback.jsx';

export default function ActiveChallengeCard({ challenge }) {
  return (
    <Card title="Active challenge" icon={Trophy} action={<Link to="/challenges" className="text-sm text-link hover:underline">All</Link>}>
      {!challenge ? (
        <EmptyState title="No active challenge">
          <Link to="/challenges" className="text-link hover:underline">Start one or join with a code</Link>
        </EmptyState>
      ) : (
        <Link to={`/challenges/${challenge.id}`} className="block rounded-lg p-1 hover:bg-surface-2">
          <p className="font-medium">{challenge.title}</p>
          <p className="mt-1 flex items-center gap-3 text-xs text-muted">
            <span className="flex items-center gap-1"><Users size={14} aria-hidden /> {challenge.participantCount} joined</span>
            <span>{challenge.daysLeft} days left</span>
          </p>
          <ProgressBar value={challenge.myProgress ?? 0} max={challenge.durationDays} />
        </Link>
      )}
    </Card>
  );
}

export function ProgressBar({ value, max }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="mt-3">
      <div className="mb-1 flex justify-between text-xs text-muted">
        <span>Your progress</span>
        <span>{value}/{max} days</span>
      </div>
      <div className="h-2 rounded-full bg-surface-2" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
        <div className="h-2 rounded-full bg-heat-3" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
