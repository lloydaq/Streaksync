import { Link } from 'react-router';
import Logo from '../components/ui/Logo.jsx';

export default function NotFoundPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-bg p-4 text-fg">
      <div className="w-full max-w-sm text-center">
        <div className="mb-6 flex justify-center"><Logo size={32} /></div>
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-muted">This page does not exist, or the link is out of date.</p>
        <Link to="/" className="btn btn-primary mt-6">Back to today</Link>
      </div>
    </main>
  );
}
