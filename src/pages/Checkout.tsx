import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, CreditCard, AlertTriangle, Lock, ArrowRight, Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import { useCart } from '../context/CartContext';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../lib/i18n';
import { availableProviders, PROVIDER_ICONS, PROVIDER_LABELS } from '../lib/payments';
import { COUNTRIES } from '../lib/countries';
import { Field, Select, Textarea } from '../components/ui/Field';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/Feedback';

export default function Checkout() {
  const { t } = useI18n();
  const { lines, subtotalUsd, reload } = useCart();
  const { money, currency, currencies, setCurrency, country, setCountry, providers, commissionRate, platform } =
    useSettings();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [note, setNote] = useState('');
  const [provider, setProvider] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Which gateways are actually keyed server-side. null = still loading, in
  // which case we show everything and let the server reject with a real reason.
  const [configured, setConfigured] = useState<Record<string, boolean> | null>(null);

  const eligible = useMemo(
    () => availableProviders(providers, country, currency.code),
    [providers, country, currency.code],
  );

  React.useEffect(() => {
    let alive = true;
    void api.orders.configured().then((map) => {
      if (alive && Object.keys(map).length) setConfigured(map);
    });
    return () => {
      alive = false;
    };
  }, []);

  const available = useMemo(
    () => (configured ? eligible.filter((p) => configured[p.id] !== false) : eligible),
    [eligible, configured],
  );

  const selected = available.find((p) => p.id === provider) ?? available[0] ?? null;

  React.useEffect(() => {
    if (available.length && !provider) setProvider(available[0].id);
  }, [available, provider]);

  if (!user) {
    return (
      <div className="container-app py-14">
        <EmptyState
          title={t('nav.login')}
          subtitle="Log in to complete your purchase."
          action={
            <Link to="/login" state={{ from: '/checkout' }} className="btn-primary mt-1">
              {t('auth.login')}
            </Link>
          }
        />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="container-app py-14">
        <EmptyState
          title={t('cart.empty')}
          subtitle={t('cart.emptySub')}
          action={
            <Link to="/browse" className="btn-primary mt-1">
              {t('home.browseAll')}
            </Link>
          }
        />
      </div>
    );
  }

  const pay = async () => {
    if (!selected) {
      toast.error(t('checkout.noProviders'));
      return;
    }
    setBusy(true);
    try {
      const orderId = await api.orders.create(currency.code, note, selected.id);
      const result = await api.orders.checkout(orderId, selected.id, country);
      await reload();
      if (result.url) {
        window.location.href = result.url;
        return;
      }
      // demo mode: payment confirmed instantly
      navigate(`/checkout/callback?order=${orderId}&status=success&provider=${selected.id}`, {
        replace: true,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
      setBusy(false);
    }
  };

  return (
    <div className="container-app py-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-white">{t('checkout.title')}</h1>
        <span className="text-sm text-ink-400">
          {lines.length} item(s) · {t('common.currency')}: {currency.code}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-5">
          {/* ------------------------------------------------------- order summary */}
          <section className="card p-5">
            <h2 className="text-base font-semibold text-white">{t('checkout.orderSummary')}</h2>
            <ul className="mt-4 divide-y divide-ink-700/70">
              {lines.map((line) =>
                line.product ? (
                  <li key={line.product_id} className="flex items-center gap-3 py-3">
                    <div className="h-12 w-14 shrink-0 overflow-hidden rounded-lg bg-ink-900">
                      {line.product.images?.[0] && (
                        <img
                          src={line.product.images[0]}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{line.product.title}</p>
                      <p className="text-xs text-ink-400">
                        {t('common.qty')}: {line.quantity}
                      </p>
                    </div>
                    <p className="text-sm font-semibold text-white">
                      {money(line.product.price_usd * line.quantity)}
                    </p>
                  </li>
                ) : null,
              )}
            </ul>
            <div className="mt-2 flex justify-between border-t border-ink-700 pt-3">
              <span className="font-semibold text-white">{t('common.total')}</span>
              <span className="font-display text-lg font-bold text-gold-400">{money(subtotalUsd)}</span>
            </div>
          </section>

          {/* ------------------------------------------------------ delivery details */}
          <section className="card p-5">
            <h2 className="text-base font-semibold text-white">Delivery details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label={t('common.country')}>
                <Select value={country ?? ''} onChange={(e) => setCountry(e.target.value || null)}>
                  <option value="">Select…</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t('common.currency')}>
                <Select value={currency.code} onChange={(e) => setCurrency(e.target.value)}>
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field className="mt-4" label={t('checkout.buyerNote')}>
              <Textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Any delivery preference (region, timing…)"
              />
            </Field>
          </section>

          {/* -------------------------------------------------------- payment method */}
          <section className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-white">{t('checkout.paymentMethod')}</h2>
              <Badge tone="ok">
                <Lock className="h-3 w-3" /> TLS secured
              </Badge>
            </div>

            {available.length === 0 ? (
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-warn-500/40 bg-warn-500/10 p-4">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn-400" />
                <div>
                  <p className="text-sm font-semibold text-warn-400">
                    {eligible.length === 0
                      ? t('checkout.noProviders')
                      : 'The payment gateway for this selection is not configured yet.'}
                  </p>
                  <p className="mt-1 text-xs text-ink-400">
                    {eligible.length === 0
                      ? 'Try another country or currency — Monime (Sierra Leone) accepts Orange Money and Afrimoney.'
                      : 'Pick a different country or currency, or contact support to complete your order.'}
                  </p>
                  <a
                    href={`mailto:${platform.support_email}`}
                    className="mt-1 block text-xs text-ink-300 underline"
                  >
                    Contact support
                  </a>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {available.map((p) => {
                  const active = selected?.id === p.id;
                  return (
                    <label
                      key={p.id}
                      className={`cursor-pointer rounded-xl border p-4 transition ${
                        active
                          ? 'border-gold-500 bg-gold-500/10 shadow-glow'
                          : 'border-ink-600 bg-ink-900/70 hover:border-ink-500'
                      }`}
                    >
                      <input
                        type="radio"
                        name="provider"
                        className="sr-only"
                        checked={active}
                        onChange={() => setProvider(p.id)}
                      />
                      <div className="flex items-center gap-3">
                        <span className="text-xl">{PROVIDER_ICONS[p.id] ?? '💳'}</span>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 text-sm font-semibold text-white">
                            {PROVIDER_LABELS[p.id] ?? p.name}
                            {p.test_mode && (
                              <span className="rounded bg-ink-700 px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink-300">
                                Test
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-xs text-ink-400">
                            {p.note ?? p.methods.join(' · ')}
                          </p>
                        </div>
                        {active && (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gold-500 text-ink-950">
                            <CreditCard className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {p.methods.map((m) => (
                          <span
                            key={m}
                            className="rounded border border-ink-700 px-1.5 py-0.5 text-[10px] text-ink-400"
                          >
                            {m.replace(/_/g, ' ')}
                          </span>
                        ))}
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            <p className="mt-4 flex items-start gap-2 text-xs text-ink-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok-400" />
              {t('checkout.secureNote')}
            </p>
          </section>
        </div>

        {/* ---------------------------------------------------------------- sidebar */}
        <aside className="card p-5 lg:sticky lg:top-32">
          <h2 className="text-base font-semibold text-white">{t('checkout.title')}</h2>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-400">{t('common.subtotal')}</dt>
              <dd className="text-white">{money(subtotalUsd)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-400">Payment fees</dt>
              <dd className="text-ink-400">included at gateway</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-400">
                {t('common.commission')} ({commissionRate}%)
              </dt>
              <dd className="text-ink-400">from seller</dd>
            </div>
            <div className="flex justify-between border-t border-ink-700 pt-2.5">
              <dt className="font-semibold text-white">{t('common.total')}</dt>
              <dd className="font-display text-xl font-bold text-gold-400">{money(subtotalUsd)}</dd>
            </div>
          </dl>

          <button
            type="button"
            className="btn-primary mt-4 w-full py-3.5"
            onClick={pay}
            disabled={busy || available.length === 0}
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> {t('checkout.processing')}
              </>
            ) : (
              <>
                {t('checkout.placeOrder')} <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <p className="mt-3 text-center text-[11px] leading-relaxed text-ink-500">
            By paying you accept the{' '}
            <Link to="/terms" className="underline hover:text-gold-400">
              {t('footer.terms')}
            </Link>
            . Orders are only marked paid after the provider confirms the transaction.
          </p>
        </aside>
      </div>
    </div>
  );
}
