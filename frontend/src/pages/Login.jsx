import { Link, Navigate, useLocation } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import PasswordField from '../components/PasswordField.jsx';
import { useAuth } from '../context/AuthContext.js';
import { useAction } from '../hooks/useResource.js';

export default function Login() {
  const { user, loading, signIn } = useAuth();
  const location = useLocation();
  const action = useAction();
  if (loading) return <p role="status">Проверяем сессию…</p>;
  if (user) return <Navigate to={location.state?.from || '/dashboard'} replace />;
  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    await action.run(() => signIn('login', form));
  }
  return <section className="auth-panel card">
    <p className="eyebrow">НОВЫЕ ВОЗМОЖНОСТИ РЯДОМ</p><h1>С возвращением</h1>
    <p className="muted">Ваш следующий шаг начинается здесь.</p>
    <form onSubmit={submit}>
      <FormField label="Электронная почта" name="email" type="email" autoComplete="email" required maxLength={254} />
      <PasswordField label="Пароль" name="password" autoComplete="current-password" required maxLength={200} />
      {action.error && <p role="alert" className="error">{action.error}</p>}
      <button className="button primary" disabled={action.busy}>{action.busy ? 'Входим…' : 'Войти в кабинет'}</button>
    </form>
    <p className="auth-switch">Первый раз здесь? <Link to="/register" state={location.state}>Создать аккаунт</Link></p>
  </section>;
}
