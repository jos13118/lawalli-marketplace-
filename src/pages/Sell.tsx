import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BadgeCheck,
  Wallet,
  Globe2,
  MessageCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../lib/i18n';
import { COUNTRIES } from '../lib/countries';
import { WITHDRAWAL_METHODS } from '../lib/payments';
import { Field, Input, Select, Textarea } from '../components/ui/Field';
import { SectionHeading } from '../components/ui/Widgets';
import { Badge } from '../components/ui/Badge';

const BENEFITS = [
  { icon: Globe2, title: 'Global audience', text: 'List your accounts to buyers in 190+ countries, 24/7.' },
  { icon: Wallet, title: 'Fair payouts', text: 'Keep 90% by default — withdraw to bank, mobile money or PayPal.' },
  { icon: BadgeCheck, title: 'Verified badge', text: 'Approved sellers get a verified badge that boosts conversions.' },
  { icon: MessageCircle, title: 'Built-in messaging', text: 'Chat with buyers in-app — no phone numbers exposed.' },
];

const STEPS = [
  { title: 'Apply', text: 'Create an account and submit your seller application.' },
  { title: 'Get verified', text: 'Our administrators review every application to keep scammers out.' },
  { title: 'List & earn', text: 'Upload listings, deliver orders and watch your wallet grow.' },
];

export default function Sell() {
  const { t } = useI18n();
  const { user, profile, refresh } = useAuth();
  const { commissionRate, money } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    display_name: profile?.display_name ?? '',
    country: profile?.country ?? '',
    bio: profile?.bio ?? '',
    payout_method: profile?.payout_method ?? 'mobile_money',
  });
  const [busy, setBusy] = useState(false);

  const status = profile?.seller_status ?? 'none';
  const approved = profile?.role === 'seller' && status === 'approved';

  const sale = 100;
  const cut = Math.round(sale * commissionRate) / 100;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/register?role=seller');
      return;
    }
    setBusy(true);
    try {
      await api.seller.apply({
        display_name: form.display_name,
        country: form.country,
        bio: form.bio,
        payout_method: form.payout_method,
      });
      await refresh();
      toast.success('Application submitted — the team will review it shortly.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {/* hero */}
      <section className="border-b border-ink-700/60 bg-grid-fade">
        <div className="container-app py-14 sm:py-16">
          <div className="max-w-2xl">
            <Badge tone="gold">{t('nav.sell')}</Badge>
            <h1 className="mt-4 text-3xl font-bold leading-tight text-white sm:text-4xl">
              {t('seller.applyTitle')}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-ink-300">{t('seller.applyText')}</p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <a href="#apply" className="btn-primary px-5 py-3">
                {t('seller.applyCta')} <ArrowRight className="h-4 w-4" />
              </a>
              <Link to="/browse" className="btn-secondary px-5 py-3">
                {t('home.browseAll')}
              </Link>
            </div>
          </div>

          {/* commission example */}
          <div className="mt-10 grid gap-4 lg:grid-cols-[1fr_1.2fr] lg:items-center">
            <div className="card p-5">
              <p className="text-xs font-bold uppercase tracking-wider text-ink-400">
                {t('admin.commission')} — live example
              </p>
              <div className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-ink-300">You sell an account for</span>
                  <span className="font-semibold text-white">{money(sale)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-ink-300">Platform commission ({commissionRate}%)</span>
                  <span className="font-semibold text-gold-400">−{money(cut)}</span>
                </div>
                <div className="flex justify-between border-t border-ink-700 pt-2.5">
                  <span className="text-ink-300">You keep</span>
                  <span className="font-semibold text-ok-400">{money(sale - cut)}</span>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {STEPS.map((step, index) => (
                <div key={step.title} className="card p-4">
                  <span className="font-display text-2xl font-bold text-gold-500">0{index + 1}</span>
                  <p className="mt-1 text-sm font-semibold text-white">{step.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-400">{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* benefits */}
      <section className="container-app py-12">
        <SectionHeading title="Why sell on Lawalli" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <div key={benefit.title} className="card p-5">
                <Icon className="h-6 w-6 text-gold-400" />
                <h3 className="mt-3 text-base font-semibold text-white">{benefit.title}</h3>
                <p className="mt-1.5 text-sm text-ink-400">{benefit.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* apply form */}
      <section id="apply" className="container-app scroll-mt-28 pb-14">
        <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <SectionHeading title="Seller application" subtitle="It takes less than two minutes." />
            <ul className="space-y-3 text-sm text-ink-300">
              {[
                'Start selling immediately — the store verifies you automatically after your first sale commission is paid',
                'No listing fees: you only pay the platform commission on sales',
                'Withdraw earnings to bank transfer, mobile money, PayPal or Paystack',
                'Seller dashboard with orders, earnings, messaging and analytics',
                'Chargebacks and scams are covered by our escrow + dispute system',
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok-400" />
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="card p-5 sm:p-6">
            {approved ? (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <CheckCircle2 className="h-10 w-10 text-ok-400" />
                <h3 className="text-lg font-semibold text-white">You are an approved seller</h3>
                <p className="text-sm text-ink-400">Your storefront and dashboard are ready.</p>
                <Link to="/seller" className="btn-primary mt-1">
                  {t('nav.seller')} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ) : status === 'pending' ? (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <Clock className="h-10 w-10 text-warn-400" />
                <h3 className="text-lg font-semibold text-white">You can start selling now</h3>
                <p className="max-w-sm text-sm text-ink-400">
                  Your application is in. List your accounts right away — the store verifies you
                  automatically as soon as your first sale commission is paid.
                </p>
                <Badge tone="warn">{t('status.pending')}</Badge>
                <Link to="/seller" className="btn-primary mt-1">
                  {t('nav.seller')} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4">
                <Field label={t('auth.displayName')}>
                  <Input
                    value={form.display_name}
                    onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                    placeholder="KingMaker SL"
                    required
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('common.country')}>
                    <Select
                      value={form.country}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
                      required
                    >
                      <option value="">Select…</option>
                      {COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Payout method">
                    <Select
                      value={form.payout_method}
                      onChange={(e) => setForm({ ...form, payout_method: e.target.value })}
                    >
                      {WITHDRAWAL_METHODS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
                <Field label="About you" hint="What do you trade? Which games?">
                  <Textarea
                    rows={4}
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.target.value })}
                    placeholder="Top-rated eFootball & EA FC trader. Fast delivery, real warranty."
                  />
                </Field>
                {!user && (
                  <p className="rounded-lg border border-warn-500/30 bg-warn-500/10 px-3 py-2 text-xs text-warn-400">
                    You need an account first — you will be redirected to sign up.
                  </p>
                )}
                <button type="submit" className="btn-primary w-full py-3" disabled={busy}>
                  {busy ? t('common.saving') : t('seller.applyCta')}
                </button>
                <p className="text-center text-xs text-ink-500">
                  By applying you agree to the{' '}
                  <Link to="/terms" className="text-gold-400 hover:underline">
                    {t('footer.terms')}
                  </Link>
                  .
                </p>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
