import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { authApi } from '../api/authApi';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/common/Button';
import { Notice } from '../components/common/Feedback';
import { Field, PasswordField } from '../components/common/Field';
import { AuthLayout } from '../components/layout/AuthLayout';
import { errorMessage } from '@/lib/format';

const EMPTY = {
  student_id: '',
  institutional_email: '',
  password: '',
  confirm_password: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
};
type FormName = keyof typeof EMPTY;

export const RegisterPage: React.FC = () => {
  const { refreshUser, isAuthenticated } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<string, string>>>({});
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  if (isAuthenticated) return <Navigate to="/dashboard" replace />;

  const bind = (name: FormName) => ({
    name,
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm((current) => ({ ...current, [name]: e.target.value }));
      setFieldErrors((current) => ({ ...current, [name]: undefined }));
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm_password) {
      setFieldErrors({ confirm_password: 'This does not match the password above.' });
      return;
    }
    setFieldErrors({});
    setIsLoading(true);
    try {
      await authApi.register({
        student_id: form.student_id.trim(),
        institutional_email: form.institutional_email.trim(),
        password: form.password,
        confirm_password: form.confirm_password,
        emergency_contact_name: form.emergency_contact_name.trim() || undefined,
        emergency_contact_phone: form.emergency_contact_phone.trim() || undefined,
      });
      await refreshUser();
    } catch (err) {
      const fields = err instanceof ApiError ? err.fields : {};
      const known = Object.fromEntries(Object.entries(fields).filter(([name]) => name in EMPTY));
      setFieldErrors(known);
      setError(
        Object.keys(known).length > 0 && Object.keys(known).length === Object.keys(fields).length
          ? 'Check the highlighted fields.'
          : errorMessage(err, 'Your account could not be activated. Try again.'),
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Activate your account"
      description="For enrolled students using the portal for the first time."
      aside={{
        title: 'What you need',
        points: [
          'Your student ID, as it appears in the university register',
          'Your university email address',
          'A guardian contact, if you want the hostel office to have one',
        ],
      }}
      footer={
        <>
          Already active?{' '}
          <Link to="/login" className="text-link">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="grid gap-5 sm:grid-cols-2">
        {error && (
          <Notice tone="error" className="sm:col-span-2">
            {error}
          </Notice>
        )}
        <Field label="Student ID" error={fieldErrors.student_id}>
          {(control) => <input {...control} {...bind('student_id')} required inputMode="numeric" autoComplete="off" />}
        </Field>
        <Field label="University email" error={fieldErrors.institutional_email}>
          {(control) => (
            <input
              {...control}
              {...bind('institutional_email')}
              required
              type="email"
              autoComplete="email"
              placeholder="name@lpu.in"
            />
          )}
        </Field>
        <PasswordField
          label="Password"
          hint="At least 8 characters"
          error={fieldErrors.password}
          autoComplete="new-password"
          {...bind('password')}
        />
        <PasswordField
          label="Confirm password"
          error={fieldErrors.confirm_password}
          autoComplete="new-password"
          {...bind('confirm_password')}
        />
        <Field label="Guardian name" optional error={fieldErrors.emergency_contact_name}>
          {(control) => <input {...control} {...bind('emergency_contact_name')} autoComplete="off" />}
        </Field>
        <Field label="Guardian phone" optional error={fieldErrors.emergency_contact_phone}>
          {(control) => <input {...control} {...bind('emergency_contact_phone')} type="tel" autoComplete="off" />}
        </Field>
        <Button type="submit" isLoading={isLoading} className="sm:col-span-2">
          Activate account
        </Button>
      </form>
    </AuthLayout>
  );
};
