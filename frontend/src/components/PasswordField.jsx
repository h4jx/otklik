import { useId, useState } from 'react';

export default function PasswordField({ label, hint, ...props }) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  const hintId = `${id}-hint`;

  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <div className="password-input">
      <input {...props} id={id} type={visible ? 'text' : 'password'}
        aria-describedby={hint ? hintId : undefined} />
      <button type="button" className="password-toggle" aria-controls={id} aria-pressed={visible}
        aria-label={`${visible ? 'Скрыть' : 'Показать'}: ${label.toLowerCase()}`}
        onClick={() => setVisible(!visible)}>
        {visible ? 'Скрыть' : 'Показать'}
      </button>
    </div>
    {hint && <small className="hint" id={hintId}>{hint}</small>}
  </div>;
}
