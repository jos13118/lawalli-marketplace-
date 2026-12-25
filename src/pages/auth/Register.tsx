import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { UserPlus, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { COUNTRIES, detectCountry } from '../../lib/countries';
import { Field, Input, Select } from '../../components/ui/Field';
import { Logo } from '../../components/ui/Logo';

export default function Register() {
  const { t } = useI18n();
  const { signUp, refresh } = useAuth();
  const { currencies, setCurrency } = useSettings();
  const toast = useToast();
  const [params] = useSearchParams();

  const [form, setForm] = useState({
    username: '',
    email: '',
    password: '',
    confirm: '',
    country: params.get('country') ?? detectCountry() ?? '',
    role: params.get('role') === 'seller' ? ('seller' as 'buyer' | 'seller') : ('buyer' as 'buyer' | 'seller'),
    terms: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^[a-z0-9_]{3,32}$/i.test(form.username.trim())) {
      setError('Username must be 3–32 characters (letters, numbers, underscore).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (form.password !== form.confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (!form.terms) {
      setError('Please accept the Terms & Conditions.');
      return;
    }

    setBusy(true);
    try {
      const countryDef = COUNTRIES.find((c) => c.code === form.country);
      await signUp({
        email: form.email.trim(),
        password: form.password,
        username: form.username.trim().toLowerCase(),
        display_name: form.username.trim(),
        country: form.country || undefined,
        currency: countryDef?.currency ?? undefined,
        role: form.role,
      });
      const match = currencies.find((c) => c.code === countryDef?.currency);
      if (match) setCurrency(match.code);
      await refresh();
      // Email verification is enforced (mailer_autoconfirm is off), so signUp
      // creates the account but NOT a session. Sending the user to home as a
      // guest would leave them wondering why log-in fails — show the existing
      // confirmation screen so they know to check their inbox.
      setDone(true);
      toast.success('Account created — check your email to confirm.');
    } catch (err) {
      const message = err instanceof Error ? err.message : t('common.error');
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="container-app flex justify-center py-16">
        <div className="card w-full max-w-md p-7 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-ok-400" />
          <h1 className="mt-4 text-xl font-bold text-white">Confirm your email</h1>
          <p className="mt-2 text-sm text-ink-400">{t('auth.confirmEmailSent')}</p>
          <Link to="/login" className="btn-primary mt-5 inline-flex">
            {t('auth.login')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container-app flex justify-center py-10 sm:py-16">
      <div className="w-full max-w-lg">
        <div className="card p-6 sm:p-7">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <Logo size="lg" showText={false} />
            <div>
              <h1 className="text-xl font-bold text-white">{t('auth.registerTitle')}</h1>
              <p className="mt-1 text-sm text-ink-400">{t('auth.registerSub')}</p>
            </div>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('auth.username')} required>
                <Input
                  value={form.username}
                  onChange={(e) => set('username', e.target.value)}
                  placeholder="ace_trader"
                  autoComplete="username"
                />
              </Field>
              <Field label={t('common.country')}>
                <Select value={form.country} onChange={(e) => set('country', e.target.value)}>
                  <option value="">Select…</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field label={t('auth.email')} required>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => set('email', e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('auth.password')} required hint="Minimum 8 characters">
                <Input
                  type="password"
                  value={form.password}
                  onChange={(e) => set('password', e.target.value)}
                  autoComplete="new-password"
                />
              </Field>
              <Field label={t('auth.confirmPassword')} required>
                <Input
                  type="password"
                  value={form.confirm}
                  onChange={(e) => set('confirm', e.target.value)}
                  autoComplete="new-password"
                />
              </Field>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-700 bg-ink-900/60 p-3.5">
              <input
                type="checkbox"
                checked={form.role === 'seller'}
                onChange={(e) => set('role', e.target.checked ? 'seller' : 'buyer')}
                className="mt-0.5 h-4 w-4 accent-gold-500"
              />
              <span className="text-sm text-ink-200">
                {t('auth.asSeller')}
                <span className="block text-xs text-ink-500">
                  You can apply for seller access now and complete verification later.
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 text-sm text-ink-300">
              <input
                type="checkbox"
                checked={form.terms}
                onChange={(e) => set('terms', e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-gold-500"
              />
              <span>
                {t('auth.terms')} — read our{' '}
                <Link to="/terms" className="text-gold-400 hover:underline">
                  {t('footer.terms')}
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="text-gold-400 hover:underline">
                  {t('footer.privacy')}
                </Link>
                .
              </span>
            </label>

            {error && (
              <p className="rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-sm text-danger-400">
                {error}
              </p>
            )}

            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              <UserPlus className="h-4 w-4" />
              {busy ? t('common.loading') : t('auth.register')}
            </button>
          </form>

          <p className="mt-4 text-center text-sm text-ink-400">
            {t('auth.haveAccount')}{' '}
            <Link to="/login" className="text-gold-400 hover:underline">
              {t('auth.login')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
