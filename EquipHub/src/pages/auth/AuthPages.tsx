import React, { useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Eye, EyeOff, KeyRound, LoaderCircle, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { apiRequest, isSupabaseDesktop } from '../../lib/api.ts';

import { AuthLayout } from './AuthLayout.tsx';

export function LoginPage() {
  const { loginWithEmail, loginWithGoogle } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);

  const handleEmailLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;
    setError('');
    const errors: { email?: string; password?: string } = {};
    if (!email.trim()) errors.email = 'Enter your email address.';
    else if (emailRef.current?.validity.typeMismatch) errors.email = 'Enter a valid email address.';
    if (!password) errors.password = 'Enter your password.';
    setFieldErrors(errors);
    if (errors.email || errors.password) {
      (errors.email ? emailRef : passwordRef).current?.focus();
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    try {
      const profile = await loginWithEmail(email.trim(), password);
      pushToast(`Welcome back, ${profile.fullName}`, 'success');
      navigate(profile.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (inFlight.current) return;
    setError('');
    inFlight.current = true;
    setSubmitting(true);
    try {
      const profile = await loginWithGoogle();
      pushToast(`Signed in as ${profile.fullName}`, 'success');
      navigate(profile.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" eyebrow="Welcome to EquipHub"
      subtitle="Sign in to access your laboratory bookings, equipment and account.">
      {error && <div className="auth-alert" role="alert"><AlertCircle size={17} aria-hidden="true" /><span>{error}</span></div>}

      {!isSupabaseDesktop() && <>
        <button type="button" className="auth-google" onClick={handleGoogleLogin} disabled={submitting}>
          <ShieldCheck className="size-4 text-[#2563EB]" aria-hidden="true" />
          Continue with University Google Account
        </button>
        <div className="auth-divider">or sign in with email</div>
      </>}

      <form onSubmit={handleEmailLogin} noValidate aria-busy={submitting} className="auth-login-form">
        <div className="auth-field">
          <label className="auth-field-label" htmlFor="login-email">University Email</label>
          <div className="auth-input-wrap">
            <Mail className="auth-input-icon" size={18} aria-hidden="true" />
            <input id="login-email" name="email" ref={emailRef} type="email" required autoComplete="username"
              autoCapitalize="none" spellCheck={false} disabled={submitting} value={email}
              onChange={e => { setEmail(e.target.value); setFieldErrors(previous => ({ ...previous, email: undefined })); setError(''); }}
              aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
              placeholder="name@university.edu" className="auth-input" />
          </div>
          {fieldErrors.email && <p id="login-email-error" role="alert" className="auth-field-error">{fieldErrors.email}</p>}
        </div>
        <div className="auth-field">
          <div className="auth-label-row">
            <label className="auth-field-label" htmlFor="login-password">Password</label>
            <Link to="/forgot-password" className="auth-link">Forgot password?</Link>
          </div>
          <div className="auth-input-wrap">
            <LockKeyhole className="auth-input-icon" size={18} aria-hidden="true" />
            <input id="login-password" name="password" ref={passwordRef} type={passwordVisible ? 'text' : 'password'}
              required autoComplete="current-password" disabled={submitting} value={password}
              onChange={e => { setPassword(e.target.value); setFieldErrors(previous => ({ ...previous, password: undefined })); setError(''); }}
              aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
              placeholder="Enter your password" className="auth-input auth-input--password" />
            <button type="button" className="auth-password-toggle" disabled={submitting}
              aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-controls="login-password" aria-pressed={passwordVisible}
              onClick={() => setPasswordVisible(visible => !visible)}>
              {passwordVisible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
            </button>
          </div>
          {fieldErrors.password && <p id="login-password-error" role="alert" className="auth-field-error">{fieldErrors.password}</p>}
        </div>
        <button type="submit" className="auth-primary" disabled={submitting}>
          {submitting ? <LoaderCircle size={18} aria-hidden="true" className="auth-spinner" /> : null}
          <span>{submitting ? 'Signing in…' : 'Sign In'}</span>
          {!submitting && <ArrowRight size={18} aria-hidden="true" />}
        </button>
        <span className="sr-only" role="status">{submitting ? 'Signing in, please wait.' : ''}</span>
      </form>
      <p className="auth-create">New to EquipHub?{' '}<Link to="/register" className="auth-link">Create account</Link></p>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { registerUser } = useAuth();
  const { pushToast } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    registrationNo: '',
    department: 'Computer & Systems Engineering',
    phone: '',
    role: 'student' as 'student' | 'lecturer',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const profile = await registerUser({
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        registrationNo: form.registrationNo,
        department: form.department,
        phone: form.phone,
        role: form.role,
      });
      pushToast('Account registered successfully', 'success');
      navigate(profile.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      wide
      subtitle="Students and lecturers can register here. Administrator access is provisioned separately."
    >
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="block text-xs font-medium text-slate-700">Role</label>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(['student', 'lecturer'] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={form.role === r}
                onClick={() => setForm((f) => ({ ...f, role: r }))}
                className={`rounded-lg border px-3 py-2 text-sm font-medium capitalize transition-colors ${
                  form.role === r
                    ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="register-fullName" className="block text-xs font-medium text-slate-700">Full Name</label>
            <input
              type="text"
              required
              id="register-fullName" name="fullName" value={form.fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
              placeholder="Kavindu Jayasinghe"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="register-registrationNo" className="block text-xs font-medium text-slate-700">Registration No.</label>
            <input
              type="text"
              required
              id="register-registrationNo" name="registrationNo" value={form.registrationNo}
              onChange={(e) => setForm((f) => ({ ...f, registrationNo: e.target.value }))}
              placeholder={form.role === 'lecturer' ? 'LEC/EE/024' : 'ENG/2024/0120'}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="register-email" className="block text-xs font-medium text-slate-700">University Email</label>
          <input
            type="email"
            required
            id="register-email" name="email" value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            placeholder="name@university.edu"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="register-department" className="block text-xs font-medium text-slate-700">Department</label>
            <input
              type="text"
              required
              id="register-department" name="department" value={form.department}
              onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="register-phone" className="block text-xs font-medium text-slate-700">Phone Number</label>
            <input
              type="tel"
              id="register-phone" name="phone" value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              placeholder="+94 77 123 4567"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="register-password" className="block text-xs font-medium text-slate-700">Password</label>
            <input
              type="password"
              required
              minLength={8}
              id="register-password" name="password" value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              placeholder="Min. 8 characters"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="register-confirmPassword" className="block text-xs font-medium text-slate-700">Confirm Password</label>
            <input
              type="password"
              required
              id="register-confirmPassword" name="confirmPassword" value={form.confirmPassword}
              onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="mt-2 w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors disabled:opacity-50"
        >
          {submitting ? 'Creating Account...' : 'Create Account'}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-slate-600">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-[#1D4ED8] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  return (
    <AuthLayout title="Forgot password" subtitle="Reset your EquipHub account password securely.">
      <p className="text-sm text-slate-700 mb-5">Contact the lab administrator with your university ID. After verifying your identity, they will give you a one-time reset code. Google users should recover their Google account directly.</p>
      <Link to="/reset-password" className="block rounded-lg bg-[#2563EB] px-4 py-2.5 text-center text-sm font-semibold text-white">Enter reset code</Link>
      <Link to="/login" className="mt-4 block text-center text-sm font-medium text-[#1D4ED8]">Back to sign in</Link>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await apiRequest(
        '/api/auth/reset-password',
        {
          method: 'POST',
          body: JSON.stringify({ token, newPassword }),
        },
        false,
      );
      pushToast('Password reset successfully. Please sign in.', 'success');
      navigate('/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Reset password"
      subtitle="Enter your new password below to restore access to your account."
    >
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reset-token" className="block text-xs font-medium text-slate-700">Reset Token</label>
          <div className="relative mt-1">
            <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              required
              id="reset-token" name="token" value={token}
              onChange={(e) => setToken(e.target.value)}
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm font-mono focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label htmlFor="reset-newPassword" className="block text-xs font-medium text-slate-700">New Password</label>
          <input
            type="password"
            required
            minLength={8}
            id="reset-newPassword" name="newPassword" value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="reset-confirmPassword" className="block text-xs font-medium text-slate-700">Confirm New Password</label>
          <input
            type="password"
            required
            id="reset-confirmPassword" name="confirmPassword" value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#1D4ED8] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50"
        >
          {loading ? 'Updating Password...' : 'Update Password'}
        </button>
      </form>

      <p className="mt-5 text-center text-xs">
        <Link to="/login" className="font-medium text-slate-600 hover:text-slate-900">
          Back to Sign In
        </Link>
      </p>
    </AuthLayout>
  );
}
