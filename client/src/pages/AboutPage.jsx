import { useState } from 'react';
import { useQuery } from '../hooks/useQuery.js';
import { graphQLFetch } from '../lib/graphQLFetch.js';
import Card from '../components/ui/Card.jsx';
import { ErrorMessage, FieldError } from '../components/ui/Feedback.jsx';
import { TextSkeleton } from '../components/PageSkeletons.jsx';

const ABOUT = `query { about }`;
const SET = `mutation setAboutMessage($message: String!) { setAboutMessage(message: $message) }`;

// Where each syllabus module shows up in the code, for the viva.
const MODULES = [
  ['JavaScript and the DOM', 'Streak maths in shared/dates.js and server/src/services/streaks.js; one delegated mouseover listener in HeatmapGrid.jsx'],
  ['MERN and React components', 'docs/hello-world/hello.html; ErrorBoundary class; DashboardPage built from Card, StatCard, TodayHabitList and YearHeatmap'],
  ['React state', 'State lives in DashboardPage; useEffect loads data in useQuery and useApi; controlled forms'],
  ['Express and APIs', 'REST routes with params and middleware; zod validation; GraphQL schema file, About API, LocalDate scalar, query variables, field errors'],
  ['Node and MongoDB', 'EventEmitter writes logs/activity.log; CSV export streams a cursor through a Transform; native driver; db:init validators; heatmap and leaderboard aggregations'],
];

export default function AboutPage() {
  const { data, error, loading, reload } = useQuery(ABOUT);
  const [message, setMessage] = useState('');
  const [fieldError, setFieldError] = useState(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setFieldError(null);
    setSaving(true);
    try {
      await graphQLFetch(SET, { message });
      setMessage('');
      reload({ quiet: true });
    } catch (err) {
      setFieldError(err.fields?.message ?? err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold">About</h1>
        <p className="mt-1 text-sm text-muted">StreakSync is a MERN habit tracker built for the Full Stack Development course, with a REST and a GraphQL API.</p>
      </header>
      <div className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-12">
        <Card title="Syllabus coverage" meta="5 modules" className="lg:col-span-8">
          <ol className="-mx-1">
            {MODULES.map(([mod, where], i) => (
              <li key={mod} className="grid gap-1 border-t border-line px-1 py-4 first:border-t-0 first:pt-1 sm:grid-cols-[28px_200px_minmax(0,1fr)] sm:gap-4">
                <span className="num hidden text-sm text-faint sm:block">{i + 1}</span>
                <p className="text-sm font-medium">{mod}</p>
                <p className="text-sm text-muted">{where}</p>
              </li>
            ))}
          </ol>
        </Card>
        <Card title="About API" meta="GraphQL" className="lg:col-span-4">
          <p className="text-xs text-faint">Current message</p>
          <div className="mt-1 min-h-10">
            {loading && !data ? <TextSkeleton lines={1} label="Loading message" /> : error ? <ErrorMessage error={error} onRetry={reload} /> : <p className="text-sm">{data.about}</p>}
          </div>
          <form onSubmit={handleSubmit} className="mt-5" noValidate>
            <label htmlFor="about-msg" className="label">New message</label>
            <input
              id="about-msg" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Set a new about message"
              aria-invalid={Boolean(fieldError)} aria-describedby="about-msg-error" className="field"
            />
            <FieldError id="about-msg-error" message={fieldError} />
            <div className="mt-4 flex justify-end">
              <button disabled={saving} className="btn btn-secondary">{saving ? 'Saving...' : 'Save message'}</button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
