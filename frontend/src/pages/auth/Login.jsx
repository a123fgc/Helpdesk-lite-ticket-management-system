import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { getApiErrorMessage } from '../../api/axios';
import { homeFor } from '../../routes/ProtectedRoute';
import Input from '../../components/common/Input';
import Button from '../../components/common/Button';
import Alert from '../../components/common/Alert';
import AuthLayout from '../../components/layout/AuthLayout';

function EyeIcon({ hidden }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4">
      {hidden ? (
        <>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.9 5.2A9.8 9.8 0 0 1 12 5c5 0 9 4.5 9 7a10.6 10.6 0 0 1-2.2 3.1M6.2 6.4C4.2 7.8 3 9.8 3 12c0 2.5 4 7 9 7a9.7 9.7 0 0 0 3.2-.5" />
        </>
      ) : (
        <>
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const user = await login(form.email, form.password);
      navigate(homeFor(user.role));
    } catch (error) {
      setErr(getApiErrorMessage(error, 'Login failed. Please check your details and try again.'));
    } finally {
      setBusy(false);
    }
  }

  const passwordToggle = (
    <button
      type="button"
      onClick={() => setShowPassword((value) => !value)}
      aria-label={showPassword ? 'Hide password' : 'Show password'}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-ink-muted transition hover:bg-muted hover:text-ink"
    >
      <EyeIcon hidden={showPassword} />
    </button>
  );

  return (
    <AuthLayout title="Welcome back" description="Sign in to pick up where you left off.">
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {err && <Alert message={err} />}
        <Input
          label="Email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          value={form.email}
          onChange={(event) => setForm({ ...form, email: event.target.value })}
        />
        <Input
          label="Password"
          name="password"
          type={showPassword ? 'text' : 'password'}
          required
          autoComplete="current-password"
          placeholder="Enter your password"
          trailing={passwordToggle}
          value={form.password}
          onChange={(event) => setForm({ ...form, password: event.target.value })}
        />

        <Button type="submit" className="w-full" loading={busy}>
          Sign in to your account
        </Button>

        <p className="text-center text-sm text-ink-soft">
          New to HelpDesk Lite?{' '}
          <Link to="/signup" className="font-semibold text-primary transition hover:text-primary-hover">Create an account</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
