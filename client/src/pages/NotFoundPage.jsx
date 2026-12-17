import { Link } from 'react-router';

export default function NotFoundPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-bg p-4 text-center text-fg">
      <div>
        <p className="text-5xl font-semibold text-heat-4">404</p>
        <p className="mt-2 text-muted">That page does not exist.</p>
        <Link to="/" className="mt-4 inline-block text-link hover:underline">Back to the dashboard</Link>
      </div>
    </main>
  );
}
