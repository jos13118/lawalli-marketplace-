import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  ShieldCheck,
  Globe2,
  LogOut,
  Save,
  KeyRound,
  BadgeCheck,
  Store,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n, LOCALES, LocaleCode } from '../../lib/i18n';
import { COUNTRIES } from '../../lib/countries';
import { api } from '../../lib/api';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { SectionHeading } from '../../components/ui/Widgets';
import { Badge } from '../../components/ui/Badge';
import { Spinner } from '../../components/ui/Feedback';

export default function Account() {
  const { t, locale, setLocale } = useI18n();
  const { user, profile, updateProfile, signOut } = useAuth();
  const { money, currency, currencies, setCurrency, country, setCountry } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    display_name: profile?.display_name ?? '',
    username: profile?.username ?? '',
    phone: profile?.phone ?? '',
    country: profile?.country ?? '',
    bio: profile?.bio ?? '',
    website: profile?.website ?? '',
    avatar_url: profile?.avatar_url ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [passwords, setPasswords] = useState({ next: '', confirm: '' });
  const [changingPassword, setChangingPassword] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      if (form.country) setCountry(form.country);
      await updateProfile({
        display_name: form.display_name.trim() || form.username,
        phone: form.phone.trim() || null,
        country: form.country || null,
        bio: form.bio.trim() || null,
        website: form.website.trim() || null,
        avatar_url: form.avatar_url.trim() || null,
      });
      toast.success('Profile saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwords.next.length < 8) {
      toast.error('Password must be at least 8 characters.');
      return;
    }
    if (passwords.next !== passwords.confirm) {
      toast.error('Passwords do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      await api.auth.updatePassword(passwords.next);
      setPasswords({ next: '', confirm: '' });
      toast.success('Password updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setChangingPassword(false);
    }
  };

  const logout = async () => {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const isSeller = profile?.role === 'seller' || profile?.seller_status !== 'none';

  return (
    <div className="container-app py-8">
      <SectionHeading
        title={t('nav.account')}
        subtitle={user?.email}
        action={
          <button type="button" className="btn-secondary text-sm" onClick={() => void logout()} disabled={signingOut}>
            <LogOut className="h-4 w-4" /> {t('auth.logout')}
          </button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
        <div className="space-y-6">
          {/* ------------------------------------------------------- profile */}
          <form onSubmit={save} className="card p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <User className="h-4 w-4 text-gold-400" /> Profile
            </h2>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label={t('auth.displayName')} required>
                <Input value={form.display_name} onChange={(e) => set('display_name', e.target.value)} />
              </Field>
              <Field label={t('auth.username')} hint="Public — cannot be changed later">
                <Input value={form.username} disabled className="opacity-60" readOnly />
              </Field>
              <Field label={t('auth.email')} hint="Login identity">
                <Input value={user?.email ?? ''} disabled className="opacity-60" readOnly />
              </Field>
              <Field label="Phone">
                <Input
                  value={form.phone}
                  onChange={(e) => set('phone', e.target.value)}
                  placeholder="+232 79 000 000"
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
              <Field label="Avatar URL">
                <Input
                  value={form.avatar_url}
                  onChange={(e) => set('avatar_url', e.target.value)}
                  placeholder="https://…"
                />
              </Field>
            </div>

            <Field className="mt-4" label="Bio" hint="Shown on your public seller profile">
              <Textarea
                rows={3}
                value={form.bio}
                onChange={(e) => set('bio', e.target.value)}
                placeholder="Tell buyers about your trading experience…"
              />
            </Field>

            <Field className="mt-4" label="Website">
              <Input
                value={form.website}
                onChange={(e) => set('website', e.target.value)}
                placeholder="https://…"
              />
            </Field>

            <div className="mt-5 flex justify-end">
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
                {saving ? t('common.saving') : t('common.save')}
              </button>
            </div>
          </form>

          {/* ----------------------------------------------------- security */}
          <form onSubmit={changePassword} className="card p-5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <KeyRound className="h-4 w-4 text-volt-400" /> Change password
            </h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="New password" required hint="Minimum 8 characters">
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={passwords.next}
                  onChange={(e) => setPasswords({ ...passwords, next: e.target.value })}
                />
              </Field>
              <Field label={t('auth.confirmPassword')} required>
                <Input
                  type="password"
                  autoComplete="new-password"
                  value={passwords.confirm}
                  onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                />
              </Field>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <button type="submit" className="btn-secondary" disabled={changingPassword}>
                {changingPassword ? <Spinner className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                Update password
              </button>
              <p className="text-xs text-ink-500">
                Sent through Supabase Auth — sessions stay valid.              </p>
            </div>
          </form>
        </div>

        {/* -------------------------------------------------------- sidebar */}
        <aside className="space-y-4">
          <div className="card p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ink-400">
              <Globe2 className="h-4 w-4 text-gold-400" /> Preferences
            </h3>

            <Field className="mt-4" label={t('common.currency')}>
              <Select value={currency.code} onChange={(e) => setCurrency(e.target.value)}>
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field className="mt-3" label={t('common.language')}>
              <Select value={locale} onChange={(e) => setLocale(e.target.value as LocaleCode)}>
                {LOCALES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.flag} {l.name}
                  </option>
                ))}
              </Select>
            </Field>

            <Field className="mt-3" label={t('common.country')}>
              <Select value={country ?? ''} onChange={(e) => setCountry(e.target.value || null)}>
                <option value="">Auto-detect</option>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>

            <p className="mt-3 text-xs text-ink-500">
              Displaying prices as {money(100)} per $100 USD.
            </p>
          </div>

          <div className="card p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ink-400">
              <BadgeCheck className="h-4 w-4 text-ok-400" /> Account status
            </h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-ink-400">Role</dt>
                <dd className="capitalize text-white">{profile?.role ?? 'buyer'}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-400">Seller status</dt>
                <dd>
                  <Badge tone={profile?.seller_status === 'approved' ? 'ok' : profile?.seller_status === 'pending' ? 'warn' : 'neutral'}>
                    {profile?.seller_status ?? 'none'}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-400">Verified</dt>
                <dd className="text-white">{profile?.is_verified ? t('common.yes') : t('common.no')}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-400">Member since</dt>
                <dd className="text-white">
                  {profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : '—'}
                </dd>
              </div>
            </dl>

            {!isSeller && (
              <Link to="/sell" className="btn-secondary mt-4 w-full">
                <Store className="h-4 w-4" /> {t('seller.applyCta')}
              </Link>
            )}
            {isSeller &&
              (profile?.seller_status === 'approved' || profile?.seller_status === 'pending') && (
                <Link to="/seller" className="btn-primary mt-4 w-full">
                  <Store className="h-4 w-4" /> {t('nav.seller')}
                </Link>
              )}
          </div>
        </aside>
      </div>
    </div>
  );
}
