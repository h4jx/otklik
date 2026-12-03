import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.js';

const labels = { user: 'Соискатель', employer: 'Работодатель', moderator: 'Модератор' };
export default function Sidebar() {
  const { user } = useAuth();
  return <aside className="sidebar">
    <p className="eyebrow">ВАШЕ ПРОСТРАНСТВО</p>
    <nav aria-label="Основная навигация">
      <NavLink to="/jobs"><span>▦</span> Найти работу</NavLink>
      {user && <NavLink to="/dashboard"><span>◈</span> Личный кабинет</NavLink>}
    </nav>
    <div className="sidebar-note"><span className="note-icon">◷</span><strong>Без ответа не оставим</strong>
      <p>После открытия отклика у работодателя есть 72 часа на решение.</p><span className="mini-label">ПРАВИЛА ПЛАТФОРМЫ</span></div>
    <div className="sidebar-bottom"><span className="status-dot" /> {user ? labels[user.role] : 'Открыто для возможностей'}</div>
  </aside>;
}
