import { Navigate } from 'react-router-dom';
import { useAppContext } from '../hooks/useAppContext';
import { isAuthenticated } from '../lib/auth';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { currentUserId } = useAppContext();
  
  if (!currentUserId || !isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }
  
  return <>{children}</>;
}