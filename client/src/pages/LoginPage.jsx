import { useEffect, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorMessage } from '../components/ui/Feedback.jsx';
import Logo from '../components/ui/Logo.jsx';

const ERRORS = {
  access_denied: 'You cancelled the GitHub sign-in.',
  bad_state: 'The sign-in link expired or was opened twice. Please try again.',
  github_failed: 'GitHub sign-in failed. Check the Client ID, secret and callback URL in server/.env.',
  github_not_configured: 'GitHub sign-in is not set up yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET to server/.env.',
};

const SHADES = ['var(--color-heat-0)', 'var(--color-heat-1)', 'var(--color-heat-2)', 'var(--color-heat-3)', 'var(--color-heat-4)'];

// A picture of the product's own object: 20 weeks of a heatmap that gets greener toward
// the right, the way a streak builds. Drawn from a fixed seed, so it is the same on every visit.
function SampleHeatmap() {
  const cells = useMemo(() => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    return Array.from({ length: 20 * 7 }, (_, i) => {
      const lift = Math.floor(i / 7) / 19; // 0 in the first week, 1 in the last
      const r = rand();
      if (r < 0.55 - lift * 0.5) return 0; // empty days get rarer
      return Math.max(1, Math.min(4, Math.round(lift * 3 + (r - 0.4) * 2)));
    });
  }, []);
  return (
    <svg viewBox="0 0 299 104" className="w-full" aria-hidden>
      {cells.map((level, i) => (
        <rect key={i} x={Math.floor(i / 7) * 15} y={(i % 7) * 15} width="12" height="12" rx="2.5" fill={SHADES[level]} />
      ))}
    </svg>
  );
}

function GithubMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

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
    <div className="w-full max-w-[400px]">
      <div className="mb-8 flex items-center gap-2 text-[15px] font-semibold"><Logo /> StreakSync</div>
      <div className="panel p-7">
        <SampleHeatmap />
        <h1 className="mt-7 text-xl font-semibold">Keep your streak going</h1>
        <p className="mt-2 text-sm text-muted">
          Tick habits each day, watch your year turn green, and race friends through 30-day challenges. Your GitHub pushes count too.
        </p>

        {(urlError || error) && (
          <div className="mt-5 space-y-2">
            {urlError && <ErrorMessage error={{ message: ERRORS[urlError] ?? 'Sign-in failed. Please try again.' }} />}
            {error && <ErrorMessage error={error} />}
          </div>
        )}

        <div className="mt-7 space-y-2.5">
          {/* A normal link, not fetch: the browser has to follow GitHub's redirects itself. */}
          {options?.github !== false && (
            <a href="/api/auth/github" className="btn btn-primary h-11 w-full">
              <GithubMark /> Sign in with GitHub
            </a>
          )}
          {options && !options.github && (
            <p className="text-xs text-faint">GitHub sign-in turns on once you add your OAuth keys to server/.env (see the README).</p>
          )}
          {options?.demo && (
            <>
              <button disabled={busy} onClick={() => demo('demo')} className="btn btn-secondary h-11 w-full">
                {busy ? 'Signing in...' : 'Try the demo account'}
              </button>
              <button disabled={busy} onClick={() => demo('friend')} className="w-full py-1 text-xs text-faint transition-colors hover:text-fg disabled:opacity-60">
                or sign in as the demo friend
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
