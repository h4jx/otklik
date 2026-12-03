import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import Sidebar from './components/Sidebar.jsx';
import ProtectedRoute from './components/ProtectedRoute.js';
import Jobs from './pages/Jobs.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import DashboardUser from './pages/DashboardUser.jsx';
import DashboardEmployer from './pages/DashboardEmployer.jsx';
import AdminPanel from './pages/AdminPanel.jsx';

function Layout() {
  return <>
    <a className="skip-link" href="#content">К содержимому</a>
    <Navbar />
    <div className="app-layout"><Sidebar /><main id="content"><Outlet /></main></div>
    <footer hidden />
  </>;
}

export default function App() {
  return <Routes><Route element={<Layout />}>
    <Route index element={<Navigate to="/jobs" replace />} />
    <Route path="jobs" element={<Jobs />} /><Route path="login" element={<Login />} />
    <Route path="register" element={<Register />} />
    <Route element={<ProtectedRoute allowedRoles={['user', 'employer', 'moderator']} />}><Route path="dashboard" element={<Dashboard />} /></Route>
    <Route element={<ProtectedRoute allowedRoles={['user']} />}><Route path="candidate" element={<DashboardUser />} /></Route>
    <Route element={<ProtectedRoute allowedRoles={['employer']} />}><Route path="employer" element={<DashboardEmployer />} /></Route>
    <Route element={<ProtectedRoute allowedRoles={['moderator']} />}><Route path="moderator" element={<AdminPanel />} /></Route>
    <Route path="forbidden" element={<section className="empty card"><h1>403 · Доступ ограничен</h1><p>Для этой страницы нужна другая роль.</p></section>} />
    <Route path="*" element={<section className="empty card"><h1>404 · Страница не найдена</h1></section>} />
  </Route></Routes>;
}
