import { useAuth } from '../context/AuthContext.js';
import DashboardUser from './DashboardUser.jsx';
import DashboardEmployer from './DashboardEmployer.jsx';
import AdminPanel from './AdminPanel.jsx';

export default function Dashboard() {
  const { user } = useAuth();
  // Сессия проверена ProtectedRoute. API независимо проверяет права на сервере.
  if (user.role === 'user') return <DashboardUser />;
  if (user.role === 'employer') return <DashboardEmployer />;
  if (user.role === 'moderator') return <AdminPanel />;
  return <p role="alert">Неизвестная роль</p>;
}
