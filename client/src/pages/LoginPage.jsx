import { useEffect, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Flame, GitCommitHorizontal, UserRound } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorMessage } from '../components/ui/Feedback.jsx';

const ERRORS = {
  access_denied: 'You cancelled the GitHub sign-in.',
  bad_state: 'The sign-in link expired or was opened twice. Please try again.',
  github_failed: 'GitHub sign-in failed. Check the Client ID, secret and callback URL in server/.env.',
  github_not_configured: 'GitHub sign-in is not set up yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to server/.env.',
};

export default function LoginPage() {
  const { user, loginDemo } = useAuth();
  const [params] = useSearchParams();
  const [options, setOptions] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/api/auth/options').then(setOptions).catch(setError);
  }, []);

  if (user) return <Navigate to="/" replace />;

  const urlError = params.get('error');

  async function demo(who) {
    setBusy(true);
    setError(null);
    try {
      await loginDemo(who);
    } catch (e) {
      setError(e.code === 'NO_DEMO_USER' ? new Error('No demo data yet. Run "npm run db:init -- --seed" first.') : e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full max-w-sm rounded-xl border border-line bg-surface p-8 text-center">
      <Flame className="mx-auto mb-3 text-heat-4" size={40} aria-hidden />
      <h1 className="text-2xl font-semibold">StreakSync</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Build habits, keep streaks, and challenge your friends.</p>

      {urlError && <div className="mb-4 text-left"><ErrorMessage error={{ message: ERRORS[urlError] ?? 'Sign-in failed. Please try again.' }} /></div>}
      {error && <div className="mb-4 text-left"><ErrorMessage error={error} /></div>}

      <div className="space-y-3">
        {/* A normal link, not fetch: the browser has to follow GitHub's redirects itself. */}
        {options?.github !== false && (
          <a href="/api/auth/github" className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 font-medium text-white hover:bg-accent-hover">
            <GitCommitHorizontal size={18} aria-hidden /> Sign in with GitHub
          </a>
        )}
        {options && !options.github && (
          <p className="text-xs text-muted">GitHub sign-in turns on once you add your OAuth keys to server/.env (see the README).</p>
        )}
        {options?.demo && (
          <>
            <button disabled={busy} onClick={() => demo('demo')} className="flex w-full items-center justify-center gap-2 rounded-lg border border-line px-4 py-2.5 text-sm hover:bg-surface-2 disabled:opacity-60">
              <UserRound size={16} aria-hidden /> Try the demo account
            </button>
            <button disabled={busy} onClick={() => demo('friend')} className="w-full text-xs text-muted hover:text-fg disabled:opacity-60">
              or sign in as the demo friend
            </button>
          </>
        )}
      </div>
    </div>
  );
}
