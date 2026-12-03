import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.js';
import otklikMark from '../assets/otklik-mark.png';

export default function Navbar() {
  const { user, logout } = useAuth();
  return <header className="navbar">
    <Link to="/jobs" className="brand" aria-label="Отклик, главная"><img className="brand-mark" src={otklikMark} alt="" width="35" height="35" />отклик<span className="brand-dot">.</span></Link>
    <div className="nav-account">{user ? <><span>{user.name}</span><button className="button ghost" onClick={logout}>Выйти</button></>
      : <><Link className="button ghost" to="/login">Войти</Link>
        <Link className="button primary nav-register" to="/register">Регистрация</Link></>}</div>
  </header>;
}
