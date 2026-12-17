import { Outlet } from 'react-router';

export default function PublicLayout() {
  return (
    <main className="grid min-h-screen place-items-center bg-bg p-4 text-fg">
      <Outlet />
    </main>
  );
}
