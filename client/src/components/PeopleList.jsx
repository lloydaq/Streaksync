import { Link } from 'react-router';
import { Check, Flame } from 'lucide-react';
import Avatar from './ui/Avatar.jsx';
import { Skeleton } from './ui/Skeleton.jsx';
import FollowButton from './FollowButton.jsx';

// A list of people: picture, name and @login (a link to their profile), their streak, and a
// Follow button beside the link (never inside it: a button in a link is invalid). `people` items: { id, login, name, avatarUrl, currentStreak?, doneToday?,
// isFollowing, isYou? }. onFollowChange(person, following) keeps the caller's copy in step.
export default function PeopleList({ people, onFollowChange, onOpen, showToday = false }) {
  return (
    <ul className="-mx-2">
      {people.map((p) => (
        <li key={p.id} className="flex min-h-14 items-center gap-2 rounded-2xl pr-2 transition-colors hover:bg-raised/60">
          <Link to={`/u/${p.login}`} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-2 pl-2">
            <span className="relative shrink-0">
              <Avatar user={p} size={40} />
              {showToday && p.doneToday && (
                <span className="absolute -bottom-0.5 -right-0.5 grid size-[18px] place-items-center rounded-full border-2 border-surface bg-accent text-black" aria-hidden>
                  <Check size={10} strokeWidth={3.5} />
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">
                {p.name || p.login}{p.isYou && <span className="font-normal text-faint"> (you)</span>}
              </span>
              <span className="num flex items-center gap-1.5 truncate text-xs text-faint">
                @{p.login}
                {p.currentStreak !== undefined && (
                  <>
                    <span aria-hidden>·</span>
                    <Flame size={12} className={p.currentStreak ? 'text-accent' : ''} aria-hidden />
                    <span>{p.currentStreak}<span className="sr-only"> day streak</span></span>
                  </>
                )}
                {showToday && <span className="sr-only">{p.doneToday ? ', done today' : ', not done today'}</span>}
              </span>
            </span>
          </Link>
          {!p.isYou && onFollowChange && (
            <FollowButton
              size="sm" login={p.login} name={p.name} following={p.isFollowing}
              onChange={(following) => onFollowChange(p, following)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

export function PeopleListSkeleton({ rows = 4, label = 'Loading people' }) {
  return (
    <ul className="-mx-2" role="status" aria-label={label} aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex min-h-14 items-center gap-3 px-2 py-2">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <span className="min-w-0 flex-1">
            <Skeleton className={`h-3.5 ${['w-32', 'w-24', 'w-40', 'w-28'][i % 4]}`} />
            <Skeleton className="mt-2 h-3 w-20" />
          </span>
          <Skeleton className="h-8 w-[84px] rounded-full" />
        </li>
      ))}
    </ul>
  );
}
