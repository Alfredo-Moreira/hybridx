import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Wordmark } from '../components/Brand.tsx';
import { Button, ErrorNote, Field, inputClass } from '../components/ui.tsx';
import { api } from '../lib/api.ts';

export function Login() {
  const qc = useQueryClient();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const login = useMutation({
    mutationFn: () => api('/api/auth/login', { method: 'POST', body: { username, password } }),
    onSuccess: () => qc.invalidateQueries(),
  });
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <h1 className="mb-3">
        <Wordmark size={44} />
      </h1>
      <p className="mb-8 text-ink-2">Strength and endurance in one training week.</p>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          login.mutate();
        }}
      >
        <Field label="Username">
          <input
            className={inputClass}
            autoComplete="username"
            autoCapitalize="none"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </Field>
        <Field label="Password">
          <input
            className={inputClass}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        <ErrorNote error={login.error} />
        <Button type="submit" className="w-full" disabled={login.isPending}>
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </main>
  );
}
