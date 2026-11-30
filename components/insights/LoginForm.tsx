'use client';

import { useActionState, useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import type { LoginState } from '@/app/insights/[key]/actions';

/** Password screen for the private insights page. Shows no data: the server only sends it after a correct password. */
export function LoginForm({ action, pathKey }: { action: (prev: LoginState, data: FormData) => Promise<LoginState>; pathKey: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [show, setShow] = useState(false);
  return (
    <main className="ins-login">
      <form action={formAction} className="ins-login-card">
        <span className="ins-login-icon" aria-hidden><Lock size={22} strokeWidth={2} /></span>
        <h1>Private insights</h1>
        <p>Enter your password to see who visits RippleOne.</p>
        <input type="hidden" name="key" value={pathKey} />
        <label className="ins-pass">
          <span className="sr-only">Password</span>
          <input name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required autoFocus
            placeholder="Password" aria-invalid={state.error ? true : undefined} aria-describedby={state.error ? 'ins-login-error' : undefined} />
          <button type="button" className="ins-pass-eye" onClick={() => setShow(s => !s)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </label>
        {state.error && <p id="ins-login-error" className="ins-login-error" role="alert">{state.error}</p>}
        <button type="submit" className="btn btn-primary ins-login-go" disabled={pending}>{pending ? 'Checking…' : 'Unlock'}</button>
      </form>
    </main>
  );
}
