import { useState } from 'react';
import { Info } from 'lucide-react';
import { useQuery } from '../hooks/useQuery.js';
import { graphQLFetch } from '../lib/graphQLFetch.js';
import Card from '../components/ui/Card.jsx';
import { Spinner, ErrorMessage, FieldError } from '../components/ui/Feedback.jsx';

const ABOUT = `query { about }`;
const SET = `mutation setAboutMessage($message: String!) { setAboutMessage(message: $message) }`;

// Where each syllabus module shows up in the code, for the viva.
const MODULES = [
  ['1. JavaScript and the DOM', 'Streak maths in shared/dates.js and server/src/services/streaks.js; one delegated mouseover listener in HeatmapGrid.jsx'],
  ['2. MERN and React components', 'docs/hello-world/hello.html; ErrorBoundary class; DashboardPage built from Card, StatCard, TodayHabitList and YearHeatmap'],
  ['3. React state', 'State lives in DashboardPage; useEffect loads data in useQuery and useApi; controlled forms'],
  ['4. Express and APIs', 'REST routes with params and middleware; zod validation; GraphQL schema file, About API, LocalDate scalar, query variables, field errors'],
  ['5. Node and MongoDB', 'EventEmitter writes logs/activity.log; CSV export streams a cursor through a Transform; native driver; db:init validators; heatmap and leaderboard aggregations'],
];

export default function AboutPage() {
  const { data, error, loading, reload } = useQuery(ABOUT);
  const [message, setMessage] = useState('');
  const [fieldError, setFieldError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setFieldError(null);
    try {
      await graphQLFetch(SET, { message });
      setMessage('');
      reload({ quiet: true });
    } catch (err) {
      setFieldError(err.fields?.message ?? err.message);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold">About StreakSync</h1>
      <Card title="About API" icon={Info}>
        {loading && !data ? <Spinner /> : error ? <ErrorMessage error={error} onRetry={reload} /> : <p className="text-sm">{data.about}</p>}
        <form onSubmit={handleSubmit} className="mt-4 flex flex-wrap gap-2">
          <label htmlFor="about-msg" className="sr-only">New message</label>
          <input
            id="about-msg" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Set a new about message"
            className="flex-1 rounded-md border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-link"
          />
          <button className="rounded-md border border-line px-4 py-2 text-sm hover:bg-surface-2">Save</button>
        </form>
        <FieldError message={fieldError} />
      </Card>
      <Card title="Syllabus coverage">
        <table className="w-full text-left text-sm">
          <tbody>
            {MODULES.map(([mod, where]) => (
              <tr key={mod} className="border-t border-line align-top">
                <th className="py-2 pr-4 font-medium whitespace-nowrap">{mod}</th>
                <td className="py-2 text-muted">{where}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
