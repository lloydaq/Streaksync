import { Outlet } from 'react-router';

export default function PublicLayout() {
  return (
    <main className="grid min-h-screen place-items-center bg-bg px-4 py-10 text-fg">
      <Outlet />
    </main>
  );
}
