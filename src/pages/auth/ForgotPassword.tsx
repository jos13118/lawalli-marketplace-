import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck, KeyRound } from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { Field, Input } from '../../components/ui/Field';
import { Logo } from '../../components/ui/Logo';

export default function ForgotPassword() {
  const { t } = useI18n();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      await api.auth.resetPassword(email.trim());
      setSent(true);
      toast.success(t('auth.resetSent'));
    } catch (err) {
      const message = err instanceof Error ? err.message : t('common.error');
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-app flex justify-center py-12 sm:py-20">
      <div className="w-full max-w-md">
        <div className="card p-6 sm:p-7">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <Logo size="lg" showText={false} />
            {sent ? <MailCheck className="h-10 w-10 text-ok-400" /> : <KeyRound className="h-10 w-10 text-gold-400" />}
            <div>
              <h1 className="text-xl font-bold text-white">{t('auth.forgot')}</h1>
              <p className="mt-1 text-sm text-ink-400">
                {sent ? t('auth.resetSent') : 'Enter your email and we will send you a reset link.'}
              </p>
            </div>
          </div>

          {!sent && (
            <form onSubmit={submit} className="space-y-4">
              <Field label={t('auth.email')} required>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </Field>
              {error && (
                <p className="rounded-lg border border-danger-500/40 bg-danger-500/10 px-3 py-2 text-sm text-danger-400">
                  {error}
                </p>
              )}
              <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
                {busy ? t('common.loading') : 'Send reset link'}
              </button>
            </form>
          )}

          <div className="mt-5 text-center text-sm">
            <Link to="/login" className="text-gold-400 hover:underline">
              ← {t('auth.login')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
