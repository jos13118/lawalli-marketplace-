import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { api } from '../../lib/api';
import { Field, Input } from '../../components/ui/Field';
import { Logo } from '../../components/ui/Logo';

export default function Login() {
  const { t } = useI18n();
  const { signIn, profile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      await signIn(email.trim(), password);
      toast.success('Welcome back!');
      const role = profile?.role;
      if (from) navigate(from, { replace: true });
      else if (role === 'admin') navigate('/admin', { replace: true });
      else if (role === 'seller' && (profile?.seller_status === 'approved' || profile?.seller_status === 'pending')) {
        navigate('/seller', { replace: true });
      } else navigate('/', { replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : t('common.error');
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-app flex justify-center py-10 sm:py-16">
      <div className="w-full max-w-md">
        <div className="card p-6 sm:p-7">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <Logo size="lg" showText={false} />
            <div>
              <h1 className="text-xl font-bold text-white">{t('auth.loginTitle')}</h1>
              <p className="mt-1 text-sm text-ink-400">{t('auth.loginSub')}</p>
            </div>
          </div>

          <form onSubmit={submit} className="space-y-4">
            <Field label={t('auth.email')} required>
              <Input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                invalid={Boolean(error)}
              />
            </Field>

            <Field label={t('auth.password')} required>
              <div className="relative">
                <Input
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pr-11"
                  invalid={Boolean(error)}
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400 hover:text-white"
                  aria-label={show ? 'Hide password' : 'Show password'}
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>

            {error && (
              <p className="rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-sm text-danger-400">
                {error}
              </p>
            )}

            <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
              <LogIn className="h-4 w-4" />
              {busy ? t('common.loading') : t('auth.login')}
            </button>
          </form>

          <div className="mt-4 flex items-center justify-between text-sm">
            <Link to="/forgot-password" className="text-gold-400 hover:underline">
              {t('auth.forgot')}
            </Link>
            <Link to="/register" className="text-ink-300 hover:text-white">
              {t('auth.noAccount')} <span className="text-gold-400">{t('nav.register')}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
