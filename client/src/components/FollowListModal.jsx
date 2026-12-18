import { useState } from 'react';
import Modal from './ui/Modal.jsx';
import { useApi } from '../hooks/useApi.js';
import { ErrorMessage, EmptyState } from './ui/Feedback.jsx';
import PeopleList, { PeopleListSkeleton } from './PeopleList.jsx';

const TABS = [
  { key: 'followers', label: (n) => (n === 1 ? 'Follower' : 'Followers') },
  { key: 'following', label: () => 'Following' },
];

// Someone's followers or the people they follow, in a sheet with a switch between the two.
// Only people with public profiles are listed; the server says how many it left out.
export default function FollowListModal({ login, name, tab: initialTab, counts, viewerSignedIn, onClose, onFollowChange }) {
  const [tab, setTab] = useState(initialTab);
  const list = useApi(`/api/public/users/${encodeURIComponent(login)}/${tab}`);
  // Follow changes made in this sheet, by person id, laid over whatever the server sent.
  const [overrides, setOverrides] = useState({});
  const people = list.loading ? null : list.data?.users.map((p) => (p.id in overrides ? { ...p, isFollowing: overrides[p.id] } : p));

  function changed(person, following) {
    setOverrides((o) => ({ ...o, [person.id]: following }));
    onFollowChange?.(person, following);
  }

  const who = name || `@${login}`;
  return (
    <Modal title={who} onClose={onClose}>
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-bg p-1" role="tablist" aria-label="Followers or following">
        {TABS.map((t) => (
          <button
            key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`num h-9 rounded-full text-sm font-medium transition-colors ${tab === t.key ? 'bg-surface-2 text-fg' : 'text-faint hover:text-fg'}`}
          >
            {counts ? `${counts[t.key]} ${t.label(counts[t.key])}` : t.label(2)}
          </button>
        ))}
      </div>
      <div className="min-h-56" role="tabpanel">
        {list.error ? (
          <ErrorMessage error={list.error} onRetry={list.reload} />
        ) : !people ? (
          <PeopleListSkeleton label={`Loading ${tab}`} />
        ) : people.length === 0 ? (
          <EmptyState title={tab === 'followers' ? 'No followers yet' : 'Not following anyone yet'}>
            {list.data.hidden > 0 ? `${list.data.hidden} with a private profile ${list.data.hidden === 1 ? 'is' : 'are'} not shown.` : null}
          </EmptyState>
        ) : (
          <>
            <PeopleList people={people} onFollowChange={viewerSignedIn ? changed : null} onOpen={onClose} />
            {list.data.hidden > 0 && (
              <p className="mt-3 text-center text-xs text-faint">
                {list.data.hidden} more with a private profile {list.data.hidden === 1 ? 'is' : 'are'} not shown.
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
