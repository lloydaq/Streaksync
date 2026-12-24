import { Flame, Trophy } from 'lucide-react';

// Badges from GET /api/me/badges or a public profile. Earned ones are lit; the rest show
// how far there is to go, as a track at the true ratio.
export default function BadgeList({ badges }) {
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {badges.map((b) => {
        const Icon = b.id.startsWith('streak') ? Flame : Trophy;
        return (
          <li key={b.id} className="flex items-center gap-4 rounded-2xl bg-surface-2 p-4">
            <span className={`grid size-12 shrink-0 place-items-center rounded-full ${b.earned ? 'bg-accent text-on-accent' : 'bg-raised text-faint'}`}>
              <Icon size={20} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                {b.title}
                <span className="sr-only">{b.earned ? '(earned)' : '(not earned yet)'}</span>
              </p>
              <p className="text-xs text-faint">{b.description}</p>
              {!b.earned && b.goal > 1 && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="track h-1 flex-1" aria-hidden><span style={{ width: `${(b.progress / b.goal) * 100}%` }} /></div>
                  <span className="num text-xs text-faint">{b.progress} / {b.goal}</span>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
