import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import PasswordField from '../components/PasswordField.jsx';
import { useAuth } from '../context/AuthContext.js';
import { useAction } from '../hooks/useResource.js';

const roles = [
  { value: 'user', title: 'Ищу работу', description: 'Резюме, вакансии и отклики', icon: '↗' },
  { value: 'employer', title: 'Ищу сотрудников', description: 'Вакансии и подбор кандидатов', icon: '◈' },
];

export default function Register() {
  const { user, loading, signIn } = useAuth();
  const location = useLocation();
  const action = useAction();
  const [role, setRole] = useState('user');

  if (loading) return <p role="status">Проверяем сессию…</p>;
  if (user) return <Navigate to="/dashboard" replace />;

  async function submit(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    await action.run(async () => {
      if (form.password !== form.confirm_password) throw new Error('Пароли не совпадают. Проверьте повтор пароля.');
      if (new TextEncoder().encode(form.password).length > 72) {
        throw new Error('Пароль слишком длинный: максимум 72 байта. Для кириллицы и эмодзи лимит достигается раньше.');
      }
      // Подтверждение нужно только форме; API получает разрешённые поля.
      const { confirm_password, ...credentials } = form;
      await signIn('register', credentials);
    });
  }

  return <section className="auth-panel register-panel card">
    <p className="eyebrow">СОЗДАЙТЕ СВОИ ВОЗМОЖНОСТИ</p>
    <h1>Давайте знакомиться</h1>
    <p className="muted">Выберите, зачем вы здесь. Для соискателя и работодателя предусмотрены разные кабинеты.</p>
    <form onSubmit={submit}>
      <fieldset className="role-picker" disabled={action.busy}>
        <legend>Как вы будете пользоваться Откликом?</legend>
        <div className="role-options">
          {roles.map((option) => <label className="role-option" key={option.value}>
            <input type="radio" name="role" value={option.value} checked={role === option.value}
              onChange={() => setRole(option.value)} required />
            <span className="role-option-body">
              <span className="role-option-icon" aria-hidden="true">{option.icon}</span>
              <strong>{option.title}</strong><small>{option.description}</small>
            </span>
          </label>)}
        </div>
      </fieldset>
      <FormField label={role === 'user' ? 'Ваше имя и фамилия' : 'Название компании или имя заказчика'}
        name="name" autoComplete={role === 'user' ? 'name' : 'organization'}
        placeholder={role === 'user' ? 'Анна Смирнова' : 'Студия Вектор'}
        required minLength={2} maxLength={100} disabled={action.busy} />
      <FormField label="Электронная почта" name="email" type="email" autoComplete="email"
        placeholder="you@example.com" required maxLength={254} disabled={action.busy} />
      <PasswordField label="Придумайте пароль" name="password" autoComplete="new-password"
        hint="От 10 символов. Можно использовать пробелы, буквы, цифры и знаки."
        required minLength={10} maxLength={72} disabled={action.busy} />
      <PasswordField label="Повторите пароль" name="confirm_password" autoComplete="new-password"
        required minLength={10} maxLength={72} disabled={action.busy} />
      <div className="registration-next" role="status">
        <strong>Что дальше?</strong>
        <p>{role === 'user'
          ? 'После регистрации заполните резюме. Инкогнито включено по умолчанию: контакты будут доступны с вашего согласия.'
          : 'После регистрации создайте первую вакансию. Она появится в поиске после проверки модератором.'}</p>
      </div>
      <p className="hint">Выбранную роль нельзя изменить в кабинете. Подтверждение почты в учебной версии не требуется.</p>
      {action.error && <p role="alert" className="error">{action.error}</p>}
      <button className="button primary" disabled={action.busy}>
        {action.busy ? 'Создаём аккаунт…' : role === 'user' ? 'Создать аккаунт соискателя' : 'Создать аккаунт работодателя'}
      </button>
    </form>
    <p className="auth-switch">Уже есть аккаунт? <Link to="/login" state={location.state}>Войти</Link></p>
    <p className="hint staff-registration-note">Доступ сотрудникам модерации выдаёт администратор сервиса. Публичной регистрации модераторов нет.</p>
  </section>;
}
