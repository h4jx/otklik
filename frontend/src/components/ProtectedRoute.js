import { createElement } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.js';

export default function ProtectedRoute({ allowedRoles }) {
  const { user, loading, error } = useAuth();
  const location = useLocation();
  if (loading) return createElement('p', { role: 'status' }, 'Проверяем сессию…');
  if (error) return createElement('p', { role: 'alert' }, `${error}. Обновите страницу или войдите снова.`);
  if (!user) return createElement(Navigate, { to: '/login', state: { from: location.pathname }, replace: true });
  if (!allowedRoles.includes(user.role)) return createElement(Navigate, { to: '/forbidden', replace: true });
  return createElement(Outlet);
}
