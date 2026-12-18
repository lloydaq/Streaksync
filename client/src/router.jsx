import { createBrowserRouter } from 'react-router';
import AppLayout from './layouts/AppLayout.jsx';
import PublicLayout from './layouts/PublicLayout.jsx';
import RequireAuth from './auth/RequireAuth.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ChallengesPage from './pages/ChallengesPage.jsx';
import ChallengeDetailPage from './pages/ChallengeDetailPage.jsx';
import AboutPage from './pages/AboutPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import HabitDetailPage from './pages/HabitDetailPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';
import FriendsPage from './pages/FriendsPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';

export const router = createBrowserRouter([
  { element: <PublicLayout />, children: [{ path: '/login', element: <LoginPage /> }] },
  // Public profiles open without signing in (the server decides who may see them).
  { path: '/u/:login', element: <ProfilePage /> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'challenges', element: <ChallengesPage /> },
      { path: 'challenges/:id', element: <ChallengeDetailPage /> },
      { path: 'habits/:id', element: <HabitDetailPage /> },
      { path: 'friends', element: <FriendsPage /> },
      { path: 'notifications', element: <NotificationsPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'about', element: <AboutPage /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
