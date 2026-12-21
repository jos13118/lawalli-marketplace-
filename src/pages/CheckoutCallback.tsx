import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  Copy,
  PackageCheck,
  ArrowRight,
  Loader2,
  Smartphone,
} from 'lucide-react';
import { api } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../lib/i18n';
import { StatusPill } from '../components/ui/Badge';
import { LoadingBlock, EmptyState } from '../components/ui/Feedback';
import { DeliveryModal } from '../components/account/DeliveryModal';
import { formatMoney } from '../lib/currencies';
import type { Order } from '../types';

export default function CheckoutCallback() {
  const { t } = useI18n();
  const { money, currencies } = useSettings();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  // The gateway charges the order's OWN currency (e.g. SLE), so the payment
  // page must show that amount — not whatever currency the viewer happens to
  // have selected, which could differ from what will actually be charged.
  const orderMoney = (amountUsd: number, code?: string | null) => {
    const def = code ? currencies.find((c) => c.code === code.toUpperCase()) : undefined;
    return def ? formatMoney(amountUsd, def) : money(amountUsd);
  };

  const orderId = params.get('order');
  const status = params.get('status') ?? 'success';
  const provider = params.get('provider') ?? 'paystack';
  const providerReference = params.get('reference') ?? params.get('provider_reference');
  // Monime payment codes have no hosted page: we show the USSD string here and
  // wait for the buyer to dial it (or for Monime's webhook to land).
  const ussd = params.get('ussd');
  const awaitingUssd = status === 'pending' && Boolean(ussd);

  const [order, setOrder] = useState<Order | null>(null);
  const [phase, setPhase] = useState<'verifying' | 'done' | 'error'>('verifying');
  const [error, setError] = useState<string | null>(null);
  const [showDelivery, setShowDelivery] = useState(false);
  const [checking, setChecking] = useState(false);
  const attempted = useRef(false);
  const busy = useRef(false);

  /** Re-reads the order and, once paid, unlocks the stored credentials. */
  const syncOrder = useCallback(
    async (opts: { verify: boolean; quiet: boolean }) => {
      if (!orderId || busy.current) return;
      busy.current = true;
      try {
        let loaded = await api.orders.get(orderId);
        if (!loaded) throw new Error('Order not found');

        // Ask the provider to confirm the money (server-to-server). We reuse the
        // provider reference captured when the checkout was created.
        const needsVerification = !['paid', 'in_delivery', 'delivered', 'completed'].includes(
          loaded.status,
        );
        if (opts.verify && needsVerification && (providerReference || loaded.payment_reference)) {
          await api.orders.verify(
            orderId,
            loaded.payment_provider ?? provider,
            providerReference ?? loaded.payment_reference ?? '',
          );
          loaded = await api.orders.get(orderId);
        }

        if (!loaded) throw new Error('Order not found');
        const nowPaid = ['paid', 'in_delivery', 'delivered', 'completed'].includes(loaded.status);
        setOrder(loaded);
        if (nowPaid || !opts.quiet) setPhase('done');

        // --- automatic account delivery ---------------------------------
        // Payment is confirmed: if this order carries login credentials the
        // server unlocks them for this buyer only, so show them right away.
        if (nowPaid) {
          try {
            const rows = await api.orders.revealCredentials(orderId);
            if (rows.length > 0) setShowDelivery(true);
          } catch {
            /* order carries no account credentials (coins, items, …) */
          }
        }
        // ----------------------------------------------------------------
      } catch (err) {
        // Still waiting for the buyer to dial the code — that is not an error.
        if (opts.quiet) {
          toast.info('Payment not confirmed yet. Dial the code, then check again.');
          return;
        }
        setError(err instanceof Error ? err.message : t('common.error'));
        setPhase('error');
      } finally {
        busy.current = false;
      }
    },
    [orderId, provider, providerReference, t, toast],
  );

  useEffect(() => {
    if (!orderId || awaitingUssd || attempted.current) return;
    attempted.current = true;
    void syncOrder({ verify: true, quiet: false });
  }, [orderId, awaitingUssd, syncOrder]);

  // Show the order summary while the buyer has not paid yet.
  useEffect(() => {
    if (!orderId || !awaitingUssd) return;
    let cancelled = false;
    api.orders
      .get(orderId)
      .then((o) => {
        if (!cancelled && o) setOrder(o);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [orderId, awaitingUssd]);

  // Monime's webhook settles the order server-side; poll so the buyer sees it
  // without having to press anything.
  useEffect(() => {
    if (!orderId || !awaitingUssd) return;
    let cancelled = false;
    const tick = async () => {
      if (cancelled || busy.current) return;
      const loaded = await api.orders.get(orderId).catch(() => null);
      if (cancelled || !loaded) return;
      setOrder(loaded);
      if (['paid', 'in_delivery', 'delivered', 'completed'].includes(loaded.status)) {
        setPhase('done');
        try {
          const rows = await api.orders.revealCredentials(orderId);
          if (!cancelled && rows.length > 0) setShowDelivery(true);
        } catch {
          /* order carries no account credentials (coins, items, …) */
        }
      }
    };
    const timer = window.setInterval(() => void tick(), 6000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [orderId, awaitingUssd]);

  const confirmPayment = async () => {
    setChecking(true);
    try {
      await syncOrder({ verify: true, quiet: true });
    } finally {
      setChecking(false);
    }
  };

  if (!orderId) {
    return (
      <div className="container-app py-16">
        <EmptyState
          title="Missing order"
          subtitle="We could not find the order reference in the address."
          action={
            <Link to="/browse" className="btn-primary mt-1">
              {t('home.browseAll')}
            </Link>
          }
        />
      </div>
    );
  }

  // Monime payment code: the buyer has not dialled the USSD string yet.
  if (awaitingUssd && phase !== 'done') {
    return (
      <div className="container-app py-12">
        <div className="mx-auto max-w-xl">
          <div className="card overflow-hidden text-center">
            <div className="bg-gold-500/10 px-6 py-7">
              <Smartphone className="mx-auto h-12 w-12 text-gold-400" />
              <h1 className="mt-3 text-xl font-bold text-white">Complete your payment</h1>
              <p className="mt-1.5 text-sm text-ink-300">
                Dial this code on your phone to pay with Orange Money or Afrimoney.
              </p>
            </div>

            <div className="px-6 py-6 text-left">
              <div className="rounded-xl border border-ink-700 bg-ink-900 p-5 text-center">
                <p className="text-xs uppercase tracking-wide text-ink-400">Dial this code</p>
                <p className="mt-2 break-all font-mono text-2xl font-bold text-volt-400">{ussd}</p>
                <button
                  type="button"
                  className="btn-secondary mt-3"
                  onClick={() => {
                    void navigator.clipboard?.writeText(ussd ?? '');
                    toast.success(t('common.copied'));
                  }}
                >
                  <Copy className="h-4 w-4" /> {t('common.copy')}
                </button>
              </div>

              {order && (
                <dl className="mt-5 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-ink-400">{t('checkout.reference')}</dt>
                    <dd className="font-mono font-semibold text-white">{order.reference}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-400">{t('common.total')}</dt>
                    <dd className="font-semibold text-gold-400">{orderMoney(order.total_usd, order.currency)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-400">{t('common.status')}</dt>
                    <dd>
                      <StatusPill status={order.status} />
                    </dd>
                  </div>
                </dl>
              )}

              <button
                type="button"
                className="btn-primary mt-5 w-full"
                onClick={() => void confirmPayment()}
                disabled={checking}
              >
                {checking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {checking ? 'Checking…' : "I've paid — check status"}
              </button>

              <p className="mt-3 text-center text-xs text-ink-400">
                Payment is confirmed automatically. This page also re-checks every few seconds.
              </p>
            </div>
          </div>

          <div className="mt-4 flex justify-center gap-4">
            <Link to={`/orders/${orderId}`} className="text-sm text-ink-400 hover:text-gold-400">
              {t('orders.track')}
            </Link>
            <Link to="/browse" className="text-sm text-ink-400 hover:text-gold-400">
              {t('home.browseAll')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'verifying') {
    return (
      <div className="container-app py-16">
        <div className="flex flex-col items-center gap-3 text-ink-400">
          <Loader2 className="h-8 w-8 animate-spin text-gold-500" />
          <p className="text-sm">Verifying your payment with the provider…</p>
        </div>
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className="container-app py-16">
        <div className="mx-auto max-w-md">
          <div className="card p-7 text-center">
            <XCircle className="mx-auto h-12 w-12 text-danger-400" />
            <h1 className="mt-4 text-xl font-bold text-white">Payment not confirmed</h1>
            <p className="mt-2 text-sm text-ink-400">
              {error ?? t('common.error')} — your order has not been marked as paid. You can retry
              from the order page or contact support.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Link to={`/orders/${orderId}`} className="btn-primary">
                {t('orders.track')}
              </Link>
              <Link to="/browse" className="btn-secondary">
                {t('home.browseAll')}
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const cancelled = status === 'cancelled';

  return (
    <div className="container-app py-12">
      <div className="mx-auto max-w-xl">
        <div className="card overflow-hidden text-center">
          <div
            className={`px-6 py-7 ${cancelled ? 'bg-danger-500/10' : 'bg-ok-500/10'}`}
          >
            {cancelled ? (
              <XCircle className="mx-auto h-12 w-12 text-danger-400" />
            ) : (
              <CheckCircle2 className="mx-auto h-12 w-12 text-ok-400" />
            )}
            <h1 className="mt-3 text-xl font-bold text-white">
              {cancelled ? 'Payment cancelled' : 'Payment received!'}
            </h1>
            <p className="mt-1.5 text-sm text-ink-300">
              {cancelled
                ? 'Your order is waiting for payment. You can complete it any time.'
                : 'Your order is confirmed and the seller has been notified to deliver.'}
            </p>
          </div>

          <div className="px-6 py-6 text-left">
            {order && (
              <dl className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between">
                  <dt className="text-ink-400">{t('checkout.reference')}</dt>
                  <dd className="flex items-center gap-2 font-mono font-semibold text-white">
                    {order.reference}
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(order.reference);
                        toast.success(t('common.copied'));
                      }}
                      className="rounded p-1 text-ink-400 hover:bg-ink-800 hover:text-white"
                      aria-label={t('common.copy')}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-400">{t('common.total')}</dt>
                  <dd className="font-semibold text-gold-400">{orderMoney(order.total_usd, order.currency)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-400">{t('common.status')}</dt>
                  <dd>
                    <StatusPill status={order.status} />
                  </dd>
                </div>
              </dl>
            )}

            <div className="mt-5 rounded-xl border border-ink-700 bg-ink-900/70 p-4 text-left">
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                <PackageCheck className="h-4 w-4 text-volt-400" /> What happens next?
              </p>
              <ol className="mt-2 space-y-1.5 text-xs text-ink-400">
                <li>1. The seller receives your order and delivers through the protected chat.</li>
                <li>2. You verify the account works, then confirm delivery.</li>
                <li>3. The payment is released to the seller and you can leave a review.</li>
              </ol>
            </div>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                className="btn-primary flex-1"
                onClick={() => navigate(order ? `/orders/${order.id}` : '/orders')}
              >
                {t('orders.track')} <ArrowRight className="h-4 w-4" />
              </button>
              <Link to="/browse" className="btn-secondary flex-1">
                {t('home.browseAll')}
              </Link>
            </div>
          </div>
        </div>
      </div>

      <DeliveryModal open={showDelivery} onClose={() => setShowDelivery(false)} orderId={orderId} />
    </div>
  );
}
