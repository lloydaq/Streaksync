import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import Card from './ui/Card.jsx';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorMessage } from './ui/Feedback.jsx';
import PeopleList, { PeopleListSkeleton } from './PeopleList.jsx';
import FindPeopleModal from './FindPeopleModal.jsx';
import FollowListModal from './FollowListModal.jsx';

const SHOW = 5;

// Today: the people you follow, their streaks, and a tick on everyone who has already done
// something today. A nudge to keep up, and the way in to finding friends.
export default function FollowingCard() {
  const { user } = useAuth();
  const following = useApi('/api/me/following');
  const [finding, setFinding] = useState(false);
  const [all, setAll] = useState(false);
  // Someone unfollowed here stays in the list (with a Follow button, to undo) until the next refresh.
  const [overrides, setOverrides] = useState({});
  const people = following.data?.map((p) => ({ ...p, isFollowing: overrides[p.id] ?? true })) ?? null;

  const refresh = async () => {
    await following.reload({ quiet: true });
    setOverrides({});
  };
  const changed = (person, isFollowing) => setOverrides((o) => ({ ...o, [person.id]: isFollowing }));

  const done = people?.filter((p) => p.doneToday).length ?? 0;
  const findButton = (
    <button onClick={() => setFinding(true)} className="btn btn-ghost -mr-2 h-9 px-3" aria-label="Find people to follow">
      <UserPlus size={16} aria-hidden /> Find
    </button>
  );

  return (
    <Card title="Following" meta={people?.length ? `${done} of ${people.length} done today` : null} action={findButton}>
      {following.error ? (
        <ErrorMessage error={following.error} onRetry={following.reload} />
      ) : !people ? (
        <PeopleListSkeleton rows={3} label="Loading people you follow" />
      ) : people.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line px-5 py-6 text-center">
          <p className="font-medium">Streaks are better with friends</p>
          <p className="mt-1 text-sm text-muted">Follow people to see their streaks here, and who has ticked today.</p>
          <button onClick={() => setFinding(true)} className="btn btn-primary mt-4"><UserPlus size={15} aria-hidden /> Find people</button>
        </div>
      ) : (
        <>
          <PeopleList people={people.slice(0, SHOW)} onFollowChange={changed} showToday />
          {people.length > SHOW && (
            <button onClick={() => setAll(true)} className="btn btn-ghost -ml-3 mt-2">See all {people.length}</button>
          )}
        </>
      )}

      {finding && <FindPeopleModal onClose={() => { setFinding(false); refresh(); }} />}
      {all && (
        <FollowListModal
          login={user.login} name="You" tab="following" viewerSignedIn
          onClose={() => { setAll(false); refresh(); }}
        />
      )}
    </Card>
  );
}
