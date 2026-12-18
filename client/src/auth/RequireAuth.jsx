import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';

export default function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return null; // the boot splash (index.html) is still covering the screen
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
