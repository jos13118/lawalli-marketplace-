import React, { useEffect, useState } from 'react';
import { Percent, Save, Building2, Home, Cog } from 'lucide-react';
import { api } from '../../lib/api';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useI18n } from '../../lib/i18n';
import { SectionHeading } from '../../components/ui/Widgets';
import { Badge } from '../../components/ui/Badge';
import { Field, Input, Textarea } from '../../components/ui/Field';
import { Spinner } from '../../components/ui/Feedback';
import type { HomeContent, PlatformSettings } from '../../types';

export default function AdminSettingsPage() {
  const { t } = useI18n();
  const { platform, home, commissionRate, money } = useSettings();
  const toast = useToast();

  const [rate, setRate] = useState(String(commissionRate));
  const [platformForm, setPlatformForm] = useState<PlatformSettings>(platform);
  const [homeForm, setHomeForm] = useState<HomeContent>(home);
  const [savingRate, setSavingRate] = useState(false);
  const [savingPlatform, setSavingPlatform] = useState(false);
  const [savingHome, setSavingHome] = useState(false);

  useEffect(() => {
    setRate(String(commissionRate));
  }, [commissionRate]);
  useEffect(() => {
    setPlatformForm(platform);
  }, [platform]);
  useEffect(() => {
    setHomeForm(home);
  }, [home]);

  const saveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(rate);
    if (Number.isNaN(value) || value < 0 || value > 50) {
      toast.error('Commission must be between 0% and 50%');
      return;
    }
    setSavingRate(true);
    try {
      await api.admin.setCommissionRate(value);
      toast.success(`Commission updated to ${value}%`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSavingRate(false);
    }
  };

  const savePlatform = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlatform(true);
    try {
      await api.admin.setSetting<PlatformSettings>('platform', platformForm);
      toast.success('Platform settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSavingPlatform(false);
    }
  };

  const saveHome = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHome(true);
    try {
      await api.admin.setSetting<HomeContent>('home_content', homeForm);
      toast.success('Homepage content saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setSavingHome(false);
    }
  };

  const example = 100;
  const cut = Math.round(example * (Number(rate) || commissionRate)) / 100;

  return (
    <div className="max-w-4xl">
      <SectionHeading
        title={t('admin.settings')}
        subtitle="Marketplace-wide configuration — changes apply immediately."
      />

      <div className="space-y-6">
        {/* ------------------------------------------------------ commission */}
        <form onSubmit={saveRate} className="card p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Percent className="h-4 w-4 text-gold-400" /> {t('admin.commission')}
          </h2>
          <p className="mt-1 text-sm text-ink-400">
            Deducted from the seller’s side of every completed order. Buyers never pay it.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-[200px_1fr] sm:items-end">
            <Field label="Rate (%)" required hint="0 – 50">
              <Input
                inputMode="decimal"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
              />
            </Field>
            <div className="rounded-xl border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-sm">
              <p className="flex justify-between text-gold-200">
                <span>Example sale</span>
                <span className="font-semibold text-white">{money(example)}</span>
              </p>
              <p className="mt-1 flex justify-between text-ink-300">
                <span>Platform commission ({rate || commissionRate}%)</span>
                <span className="text-gold-400">−{money(cut)}</span>
              </p>
              <p className="mt-1 flex justify-between border-t border-gold-500/20 pt-1.5">
                <span className="text-gold-200">Seller receives</span>
                <span className="font-semibold text-ok-400">{money(example - cut)}</span>
              </p>
            </div>
          </div>

          <button type="submit" className="btn-primary mt-4" disabled={savingRate}>
            {savingRate ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {t('common.save')}
          </button>
        </form>

        {/* -------------------------------------------------------- platform */}
        <form onSubmit={savePlatform} className="card p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Building2 className="h-4 w-4 text-volt-400" /> Platform identity & support
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Platform name" required>
              <Input
                value={platformForm.name}
                onChange={(e) => setPlatformForm({ ...platformForm, name: e.target.value })}
              />
            </Field>
            <Field label="Tagline">
              <Input
                value={platformForm.tagline}
                onChange={(e) => setPlatformForm({ ...platformForm, tagline: e.target.value })}
              />
            </Field>
            <Field label="Support email">
              <Input
                type="email"
                value={platformForm.support_email}
                onChange={(e) =>
                  setPlatformForm({ ...platformForm, support_email: e.target.value })
                }
              />
            </Field>
            <Field label="Support phone">
              <Input
                value={platformForm.support_phone}
                onChange={(e) =>
                  setPlatformForm({ ...platformForm, support_phone: e.target.value })
                }
              />
            </Field>
            <Field label="WhatsApp">
              <Input
                value={platformForm.whatsapp}
                onChange={(e) => setPlatformForm({ ...platformForm, whatsapp: e.target.value })}
              />
            </Field>
            <Field label="Home country">
              <Input
                value={platformForm.country}
                onChange={(e) => setPlatformForm({ ...platformForm, country: e.target.value })}
                maxLength={2}
              />
            </Field>
          </div>
          <button type="submit" className="btn-primary mt-4" disabled={savingPlatform}>
            {savingPlatform ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {t('common.save')}
          </button>
        </form>

        {/* ----------------------------------------------------------- home */}
        <form onSubmit={saveHome} className="card p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Home className="h-4 w-4 text-ok-400" /> Homepage content
          </h2>
          <div className="mt-4 space-y-4">
            <Field label="Hero title">
              <Input
                value={homeForm.hero_title}
                onChange={(e) => setHomeForm({ ...homeForm, hero_title: e.target.value })}
              />
            </Field>
            <Field label="Hero subtitle">
              <Textarea
                rows={2}
                value={homeForm.hero_subtitle}
                onChange={(e) => setHomeForm({ ...homeForm, hero_subtitle: e.target.value })}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Primary button">
                <Input
                  value={homeForm.hero_cta_buy}
                  onChange={(e) => setHomeForm({ ...homeForm, hero_cta_buy: e.target.value })}
                />
              </Field>
              <Field label="Secondary button">
                <Input
                  value={homeForm.hero_cta_sell}
                  onChange={(e) => setHomeForm({ ...homeForm, hero_cta_sell: e.target.value })}
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {homeForm.stats.map((stat, index) => (
                <div key={index} className="rounded-xl border border-ink-700 bg-ink-900/60 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">
                    Stat {index + 1}
                  </p>
                  <Input
                    className="mt-2"
                    value={stat.value}
                    onChange={(e) =>
                      setHomeForm({
                        ...homeForm,
                        stats: homeForm.stats.map((s, i) =>
                          i === index ? { ...s, value: e.target.value } : s,
                        ),
                      })
                    }
                  />
                  <Input
                    className="mt-2"
                    value={stat.label}
                    onChange={(e) =>
                      setHomeForm({
                        ...homeForm,
                        stats: homeForm.stats.map((s, i) =>
                          i === index ? { ...s, label: e.target.value } : s,
                        ),
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </div>
          <button type="submit" className="btn-primary mt-4" disabled={savingHome}>
            {savingHome ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {t('common.save')}
          </button>
        </form>

        {/* --------------------------------------------------- infrastructure */}
        <div className="card p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Cog className="h-4 w-4 text-ink-400" /> Infrastructure status
          </h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li className="flex items-center justify-between rounded-lg bg-ink-900 px-3.5 py-2.5">
              <span className="text-ink-300">Data layer</span>
              <Badge tone="ok">Supabase connected</Badge>
            </li>
            <li className="flex items-center justify-between rounded-lg bg-ink-900 px-3.5 py-2.5">
              <span className="text-ink-300">Payment providers</span>
              <span className="text-ink-400">Paystack · Flutterwave · Stripe · PayPal</span>
            </li>
            <li className="flex items-center justify-between rounded-lg bg-ink-900 px-3.5 py-2.5">
              <span className="text-ink-300">Payment verification</span>
              <Badge tone="ok">Server-side only</Badge>
            </li>
          </ul>
          <p className="mt-3 text-xs text-ink-500">
            Provider API keys are stored as Supabase Edge Function secrets — never in the browser
            bundle. See <span className="text-ink-300">docs/payments.md</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
