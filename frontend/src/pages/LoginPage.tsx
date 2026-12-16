import React, { useState } from 'react';
import { Link, Navigate, useLocation, type Location } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/common/Button';
import { Notice } from '../components/common/Feedback';
import { Field, PasswordField } from '../components/common/Field';
import { AuthLayout } from '../components/layout/AuthLayout';
import { errorMessage } from '@/lib/format';

/** Off on a published site, unless it is built with VITE_SHOW_DEMO_ACCOUNTS=true. */
const SHOW_DEMO = import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === 'true';
const DEMO_PASSWORD = 'Password123!';
const DEMO_ACCOUNTS = [
  { label: 'Student', id: '12400001' },
  { label: 'Warden', id: 'warden.boys@lpu.in' },
  { label: 'Administrator', id: 'admin@lpu.in' },
];

export const LoginPage: React.FC = () => {
  const { login, isAuthenticated } = useAuth();
  const from = (useLocation().state as { from?: Location } | null)?.from;

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // Back to the page that asked for sign-in, with the room it was about.
  if (isAuthenticated) {
    return <Navigate to={from ? `${from.pathname}${from.search}` : '/dashboard'} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await login(identifier.trim(), password);
    } catch (err) {
      setError(errorMessage(err, 'You could not be signed in. Try again.'));
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      description="Use your student ID or university email."
      aside={{
        title: 'Your hostel, from application to allotment',
        points: [
          'Compare all hostels and open their floor plans',
          'Rank up to three choices and follow the review',
          'Request gate passes and report room problems',
        ],
      }}
      footer={
        <>
          First time here?{' '}
          <Link to="/register" className="text-link">
            Activate your student account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="grid gap-5">
        {from && !error && <Notice>Sign in to continue to that page.</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
        <Field label="Student ID or email">
          {(control) => (
            <input
              {...control}
              name="username"
              required
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="12400001 or name@lpu.in"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
            />
          )}
        </Field>
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" isLoading={isLoading}>
          Sign in
        </Button>
      </form>

      {SHOW_DEMO && (
        <section aria-labelledby="demo-heading" className="mt-8 border-t border-border pt-5">
          <h2 id="demo-heading" className="text-sm font-semibold">
            Demo accounts
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Fills in the form. The demo password is {DEMO_PASSWORD}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <Button
                key={account.id}
                variant="secondary"
                size="sm"
                onClick={() => {
                  setIdentifier(account.id);
                  setPassword(DEMO_PASSWORD);
                  setError('');
                }}
              >
                {account.label}
              </Button>
            ))}
          </div>
        </section>
      )}
    </AuthLayout>
  );
};
