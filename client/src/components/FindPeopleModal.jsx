import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Search } from 'lucide-react';
import Modal from './ui/Modal.jsx';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorMessage } from './ui/Feedback.jsx';
import PeopleList, { PeopleListSkeleton } from './PeopleList.jsx';

// Search people with public profiles by login or name, and follow them from the results.
export default function FindPeopleModal({ onClose, onFollowChange }) {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [state, setState] = useState({ results: null, loading: false, error: null });
  const seq = useRef(0);
  const inputRef = useRef(null);

  useEffect(() => inputRef.current?.focus(), []);

  // Search as you type, 200ms after the last key. Answers to older queries are dropped.
  useEffect(() => {
    const query = q.trim();
    const mine = ++seq.current;
    if (!query) {
      setState({ results: null, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    const t = setTimeout(async () => {
      try {
        const results = await api(`/api/users/search?q=${encodeURIComponent(query)}`);
        if (mine === seq.current) setState({ results, loading: false, error: null });
      } catch (error) {
        if (mine === seq.current) setState({ results: null, loading: false, error });
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  function changed(person, following) {
    setState((s) => ({ ...s, results: s.results?.map((p) => (p.id === person.id ? { ...p, isFollowing: following } : p)) }));
    onFollowChange?.(person, following);
  }

  const { results, loading, error } = state;
  return (
    <Modal title="Find people" onClose={onClose}>
      <label className="relative block">
        <span className="sr-only">Search by name or GitHub login</span>
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
        <input
          ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} maxLength={39}
          placeholder="Name or GitHub login" className="field pl-10" type="search" autoComplete="off" autoCapitalize="none" spellCheck={false}
        />
      </label>
      <div className="mt-4 min-h-56" aria-live="polite">
        {error ? (
          <ErrorMessage error={error} />
        ) : loading && !results ? (
          <PeopleListSkeleton rows={3} label="Searching" />
        ) : results === null ? (
          <p className="py-6 text-center text-sm text-faint">Follow friends to see their streaks on your Today page.</p>
        ) : results.length === 0 ? (
          <p className="py-6 text-center text-sm text-faint">Nobody with a public profile matches "{q.trim()}".</p>
        ) : (
          <PeopleList people={results} onFollowChange={changed} onOpen={onClose} />
        )}
      </div>
      {!user.publicProfile && (
        <p className="mt-4 rounded-2xl bg-bg p-3 text-xs text-muted">
          Your profile is private, so nobody can find or follow you.{' '}
          <Link to="/settings" onClick={onClose} className="link">Make it public</Link>
        </p>
      )}
    </Modal>
  );
}
