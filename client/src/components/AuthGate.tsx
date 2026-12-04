import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api, UNAUTHORIZED, type AuthState } from '../api';
import { EyeIcon, EyeOffIcon, LockIcon, SendIcon } from './Icons';

/** Renders the app only once the server accepts this browser's session. */
export function AuthGate({ children }: { children: (auth: AuthState, signOut: () => void) => ReactNode }) {
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = () =>
    api
      .session()
      .then((s) => {
        setAuth(s);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));

  useEffect(() => {
    void check();
    const onUnauthorized = () => setAuth((a) => (a ? { ...a, authenticated: false } : a));
    window.addEventListener(UNAUTHORIZED, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED, onUnauthorized);
  }, []);

  const signOut = () => {
    void api.logout().finally(() => setAuth((a) => (a ? { ...a, authenticated: false } : a)));
  };

  if (!auth) {
    return (
      <div className="auth-screen">
        {error ? (
          <div className="auth-card">
            <p className="auth-error">Can't reach the server: {error}</p>
            <button type="button" className="auth-retry" onClick={() => void check()}>
              Try again
            </button>
          </div>
        ) : null}
      </div>
    );
  }
  if (!auth.authenticated) return <Login onDone={setAuth} />;
  return <>{children(auth, signOut)}</>;
}

function Login({ onDone }: { onDone: (s: AuthState) => void }) {
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await api.login(password));
    } catch (err) {
      setError((err as Error).message);
      setPassword('');
      input.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-badge">
          <LockIcon size={22} />
        </div>
        <h1 className="auth-title">
          <span className="gradient-text">Welcome back</span>
        </h1>
        <p className="auth-sub">Enter the password to open Roo.</p>
        <div className={`auth-field${error ? ' invalid' : ''}`}>
          <input
            ref={input}
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Password"
            aria-label="Password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide' : 'Show'}>
            {show ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
          </button>
          <button type="submit" className="auth-submit" disabled={!password || busy} aria-label="Sign in" title="Sign in">
            <SendIcon size={18} />
          </button>
        </div>
        <p className="auth-error" role="alert">
          {error ?? ' '}
        </p>
      </form>
    </div>
  );
}
