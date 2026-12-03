import { createContext, createElement, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem('token'));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const logout = useCallback(() => {
    sessionStorage.removeItem('token');
    setToken(null);
    setUser(null);
    setError('');
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    if (!token) { setLoading(false); return; }
    api('/auth/me', { token }).then((value) => { if (active) setUser(value); })
      .catch((cause) => { if (active) { setUser(null); setError(cause.message); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    window.addEventListener('session-expired', logout);
    return () => window.removeEventListener('session-expired', logout);
  }, [logout]);

  async function signIn(mode, credentials) {
    const session = await api(`/auth/${mode}`, { method: 'POST', body: credentials, token: null });
    sessionStorage.setItem('token', session.token);
    setUser(session.user);
    setToken(session.token);
    setError('');
  }

  const refreshUser = useCallback(async () => {
    const value = await api('/auth/me');
    setUser(value);
  }, []);

  return createElement(AuthContext.Provider,
    { value: { token, user, loading, error, signIn, logout, refreshUser } }, children);
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth requires AuthProvider');
  return context;
}
