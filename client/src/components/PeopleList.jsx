import { Link } from 'react-router';
import { Check, Flame, Trophy, UserCheck, Users, Sparkles, X } from 'lucide-react';
import Avatar from './ui/Avatar.jsx';
import GithubMark from './ui/GithubMark.jsx';
import { Skeleton } from './ui/Skeleton.jsx';
import FollowButton from './FollowButton.jsx';

// Why someone is suggested, as a small icon in front of the reason text.
const REASON_ICON = { 'follows-you': UserCheck, github: GithubMark, challenge: Trophy, mutual: Users, popular: Sparkles };

// A list of people: picture, name and a second line (a link to their profile), and a Follow
// button beside the link (never inside it: a button in a link is invalid).
// `people` items: { id, login, name, avatarUrl, currentStreak?, doneToday?, isFollowing, isYou?,
// reason?: { kind, text } }. With `reason` the second line says why they are suggested.
// onFollowChange(person, following) keeps the caller's copy in step; onDismiss(person) adds an X.
// `leaving` is a Set of ids that are animating out (they collapse, then the caller drops them).
export default function PeopleList({ people, onFollowChange, onDismiss, onOpen, showToday = false, leaving, animate = false }) {
  return (
    <ul className="-mx-2">
      {people.map((p, i) => {
        const ReasonIcon = p.reason ? REASON_ICON[p.reason.kind] ?? Users : null;
        return (
          <li
            key={p.id}
            className={`people-row ${animate ? 'people-row-enter' : ''}`}
            data-leaving={leaving?.has(p.id) ? 'true' : undefined}
            style={animate ? { animationDelay: `${Math.min(i, 10) * 35}ms` } : undefined}
          >
            <div className="people-row__inner">
              <div className="flex min-h-14 items-center gap-2 rounded-2xl pr-2 transition-colors hover:bg-raised/60">
                <Link to={`/u/${p.login}`} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-2 pl-2">
                  <span className="relative shrink-0">
                    <Avatar user={p} size={40} />
                    {showToday && p.doneToday && (
                      <span className="absolute -bottom-0.5 -right-0.5 grid size-[18px] place-items-center rounded-full border-2 border-surface bg-accent text-on-accent" aria-hidden>
                        <Check size={10} strokeWidth={3.5} />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium">
                      <span className="truncate">
                        {p.name || p.login}{p.isYou && <span className="font-normal text-faint"> (you)</span>}
                      </span>
                      {/* With a reason, the streak sits beside the name so the reason gets the whole second line. */}
                      {ReasonIcon && <Streak value={p.currentStreak} />}
                    </span>
                    {ReasonIcon ? (
                      <span className="mt-0.5 flex min-w-0 items-start gap-1.5 text-xs leading-4 text-faint">
                        <ReasonIcon size={12} className="mt-0.5 shrink-0" aria-hidden />
                        <span className="line-clamp-2">{p.reason.text}</span>
                      </span>
                    ) : (
                      <span className="num flex min-w-0 items-center gap-1.5 text-xs text-faint">
                        <span className="truncate">@{p.login}</span>
                        {p.currentStreak !== undefined && <><span aria-hidden>·</span><Streak value={p.currentStreak} /></>}
                        {showToday && <span className="sr-only">{p.doneToday ? ', done today' : ', not done today'}</span>}
                      </span>
                    )}
                  </span>
                </Link>
                {!p.isYou && onFollowChange && (
                  <FollowButton
                    size="sm" login={p.login} name={p.name} following={p.isFollowing}
                    onChange={(following) => onFollowChange(p, following)}
                  />
                )}
                {onDismiss && (
                  <button
                    type="button" onClick={() => onDismiss(p)} className="btn btn-icon -mr-1 size-8 shrink-0"
                    aria-label={`Hide ${p.name || p.login} from suggestions`} title="Not now"
                  >
                    <X size={15} aria-hidden />
                  </button>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Streak({ value }) {
  if (value === undefined) return null;
  return (
    <span className="num flex shrink-0 items-center gap-1 text-xs font-normal text-faint">
      <Flame size={12} className={value ? 'text-accent' : ''} aria-hidden />
      <span>{value}<span className="sr-only"> day streak</span></span>
    </span>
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
