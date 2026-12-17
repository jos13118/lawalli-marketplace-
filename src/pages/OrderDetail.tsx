import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Copy,
  CheckCircle2,
  Clock,
  Truck,
  Wallet,
  ShieldAlert,
  Star,
  ChevronLeft,
  Loader2,
  PackageSearch,
  KeyRound,
  Camera,
} from 'lucide-react';
import { api } from '../lib/api';
import { signedUrls, DELIVERY_EVIDENCE_BUCKET } from '../lib/storage';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../lib/i18n';
import { Modal } from '../components/ui/Modal';
import { Field, Select, Textarea } from '../components/ui/Field';
import { StatusPill } from '../components/ui/Badge';
import { EmptyState, LoadingBlock } from '../components/ui/Feedback';
import { Avatar } from '../components/ui/Widgets';
import { DeliveryModal } from '../components/account/DeliveryModal';
import type { Order, OrderItem } from '../types';

const STEPS = [
  { key: 'ordered', labelKey: 'orders.ordered', icon: Clock },
  { key: 'paid', labelKey: 'orders.paid', icon: Wallet },
  { key: 'delivered', labelKey: 'orders.delivered', icon: Truck },
  { key: 'released', labelKey: 'orders.released', icon: CheckCircle2 },
];

const ACTIVE_FOR = {
  ordered: ['pending_payment', 'payment_processing', 'paid', 'in_delivery', 'delivered', 'completed', 'disputed'],
  paid: ['paid', 'in_delivery', 'delivered', 'completed'],
  delivered: ['in_delivery', 'delivered', 'completed'],
  released: ['completed'],
};

export default function OrderDetail() {
  const { id = '' } = useParams();
  const { t } = useI18n();
  const { money, commissionRate, country } = useSettings();
  const { user, isAdmin } = useAuth();
  const toast = useToast();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [dispute, setDispute] = useState({ reason: 'Item not received', description: '' });
  const [reviewFor, setReviewFor] = useState<OrderItem | null>(null);
  const [review, setReview] = useState({ rating: 5, comment: '' });
  const [showDelivery, setShowDelivery] = useState(false);

  const load = useCallback(async () => {
    const loaded = await api.orders.get(id);
    setOrder(loaded);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    setLoading(true);
    void load().catch(() => setLoading(false));
  }, [load]);

  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});

  // Proof-of-delivery screenshots live in a private bucket: resolve them to
  // short-lived signed URLs (RLS still restricts access to buyer/seller/admin).
  useEffect(() => {
    const paths: string[] = [];
    for (const item of order?.order_items ?? []) {
      for (const entry of item.delivery_evidence ?? []) {
        if (entry.path) paths.push(entry.path);
      }
    }
    if (!paths.length) {
      setEvidenceUrls({});
      return;
    }
    let cancelled = false;
    void signedUrls(DELIVERY_EVIDENCE_BUCKET, paths).then((map) => {
      if (!cancelled) setEvidenceUrls(map);
    });
    return () => {
      cancelled = true;
    };
  }, [order]);

  const run = async (action: () => Promise<unknown>, successMessage: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(successMessage);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="container-app py-10">
        <LoadingBlock />
      </div>
    );
  }

  if (!order || (order.buyer_id !== user?.id && !isAdmin && !(order.order_items ?? []).some((i) => i.seller_id === user?.id))) {
    return (
      <div className="container-app py-16">
        <EmptyState
          icon={<PackageSearch className="h-6 w-6" />}
          title="Order not found"
          subtitle="This order does not exist or does not belong to you."
          action={
            <Link to="/orders" className="btn-primary mt-1">
              {t('orders.title')}
            </Link>
          }
        />
      </div>
    );
  }

  const items = order.order_items ?? [];
  const evidenceEntries = items.flatMap((item) =>
    (item.delivery_evidence ?? []).map((entry) => ({ item, entry })),
  );
  const firstDeliveredAt = items.find((i) => i.delivered_at)?.delivered_at ?? null;
  const stepReached = (key: keyof typeof ACTIVE_FOR) => {
    if (key === 'ordered') return true;
    if (key === 'paid') return Boolean(order.paid_at);
    if (key === 'delivered') return Boolean(firstDeliveredAt) || order.status === 'completed';
    if (key === 'released') return order.status === 'completed';
    return false;
  };

  const awaitingPayment = order.status === 'pending_payment' || order.status === 'payment_processing';
  const awaitingDelivery = order.status === 'paid' || order.status === 'in_delivery';
  const canComplete = order.status === 'delivered' || order.status === 'in_delivery' || order.status === 'paid';
  const canDispute = ['paid', 'in_delivery', 'delivered', 'completed'].includes(order.status);

  // credentials are only ever unlocked for a verified payment
  const hasAccountDelivery =
    ['paid', 'in_delivery', 'delivered', 'completed'].includes(order.status) &&
    items.some((i) => i.product?.delivery_type === 'account' && i.product?.has_credentials);

  const completePayment = () =>
    run(async () => {
      const result = await api.orders.checkout(
        order.id,
        order.payment_provider ?? 'paystack',
        country,
      );
      if (result.url) {
        window.location.href = result.url;
        return;
      }
      await load();
    }, t('orders.payNow'));

  return (
    <div className="container-app py-8">
      <Link
        to="/orders"
        className="mb-4 inline-flex items-center gap-1 text-sm text-ink-400 hover:text-gold-400"
      >
        <ChevronLeft className="h-4 w-4" /> {t('orders.title')}
      </Link>

      {/* header */}
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-lg font-bold text-white">{order.reference}</span>
              <StatusPill status={order.status} />
            </p>
            <p className="mt-1 text-sm text-ink-400">
              {t('common.date')}: {new Date(order.created_at).toLocaleString()}
            </p>
          </div>
          <div className="text-right">
            <p className="font-display text-2xl font-bold text-gold-400">{money(order.total_usd)}</p>
            <button
              type="button"
              className="mt-1 inline-flex items-center gap-1.5 text-xs text-ink-400 hover:text-white"
              onClick={() => {
                void navigator.clipboard?.writeText(order.reference);
                toast.success(t('common.copied'));
              }}
            >
              <Copy className="h-3.5 w-3.5" /> {t('common.copy')}
            </button>
          </div>
        </div>

        {/* timeline */}
        <ol className="mt-6 grid gap-3 sm:grid-cols-4">
          {STEPS.map((step) => {
            const Icon = step.icon;
            const reached = stepReached(step.key as keyof typeof ACTIVE_FOR);
            return (
              <li
                key={step.key}
                className={`relative rounded-xl border p-3.5 ${
                  reached ? 'border-ok-500/40 bg-ok-500/10' : 'border-ink-700 bg-ink-900/60'
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${reached ? 'text-ok-400' : 'text-ink-500'}`}
                />
                <p
                  className={`mt-2 text-sm font-semibold ${reached ? 'text-white' : 'text-ink-400'}`}
                >
                  {t(step.labelKey)}
                </p>
                <p className="text-[11px] text-ink-500">
                  {step.key === 'ordered' && new Date(order.created_at).toLocaleDateString()}
                  {step.key === 'paid' && order.paid_at && new Date(order.paid_at).toLocaleDateString()}
                  {step.key === 'delivered' &&
                    firstDeliveredAt &&
                    new Date(firstDeliveredAt).toLocaleDateString()}
                  {step.key === 'released' &&
                    order.completed_at &&
                    new Date(order.completed_at).toLocaleDateString()}
                </p>
              </li>
            );
          })}
        </ol>

        {/* actions */}
        <div className="mt-5 flex flex-wrap gap-2">
          {hasAccountDelivery && (
            <button type="button" className="btn-primary" onClick={() => setShowDelivery(true)}>
              <KeyRound className="h-4 w-4" /> {t('orders.viewAccount')}
            </button>
          )}

          {awaitingPayment && (
            <>
              <button type="button" className="btn-primary" onClick={completePayment} disabled={busy}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
                {t('orders.payNow')}
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(t('orders.cancelOrder') + '?')) {
                    void run(() => api.orders.cancel(order.id), 'Order cancelled');
                  }
                }}
              >
                {t('orders.cancelOrder')}
              </button>
            </>
          )}

          {awaitingDelivery && (
            <span className="inline-flex items-center gap-2 rounded-xl border border-volt-500/40 bg-volt-500/10 px-4 py-2.5 text-sm text-volt-300">
              <Truck className="h-4 w-4" /> Waiting for the seller to deliver…
            </span>
          )}

          {canComplete && (
            <button
              type="button"
              className="btn-primary"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t('orders.complete') + '?')) {
                  void run(() => api.orders.complete(order.id), t('orders.completed'));
                }
              }}
            >
              <CheckCircle2 className="h-4 w-4" /> {t('orders.complete')}
            </button>
          )}

          {canDispute && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setDisputeOpen(true)}
              disabled={busy}
            >
              <ShieldAlert className="h-4 w-4" /> {t('orders.openDispute')}
            </button>
          )}
        </div>
      </div>

      {/* items */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_320px] lg:items-start">
        <section className="card overflow-hidden">
          <h2 className="border-b border-ink-700 px-5 py-4 text-base font-semibold text-white">
            {t('checkout.orderSummary')}
          </h2>
          <ul className="divide-y divide-ink-700/70">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-ink-900">
                  {item.image_snapshot && (
                    <img src={item.image_snapshot} alt="" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">{item.title_snapshot}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-400">
                    <Avatar
                      name={item.seller?.display_name || item.seller?.username || 'Seller'}
                      url={item.seller?.avatar_url}
                      size="sm"
                      verified={item.seller?.is_verified}
                    />
                    {item.seller?.username && (
                      <Link
                        to={`/seller/${item.seller.username}`}
                        className="hover:text-gold-400"
                      >
                        @{item.seller.username}
                      </Link>
                    )}
                    <span>· {t('common.qty')}: {item.quantity}</span>
                  </div>
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold text-white">{money(item.price_usd * item.quantity)}</p>
                  <p className="text-xs text-ink-500">
                    {t('common.commission')}: {money(item.commission_usd)}
                  </p>
                </div>
                <StatusPill status={item.delivery_status} />

                {order.status === 'completed' && (
                  <button
                    type="button"
                    className="btn-ghost shrink-0 text-xs"
                    onClick={() => setReviewFor(item)}
                  >
                    <Star className="h-3.5 w-3.5" /> {t('orders.leaveReview')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <aside className="space-y-4">
          <div className="card p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-ink-400">
              Payment
            </h3>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-400">Provider</dt>
                <dd className="capitalize text-white">{order.payment_provider ?? '—'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-400">Transaction</dt>
                <dd className="max-w-[160px] truncate font-mono text-xs text-ink-200">
                  {order.payment_reference ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-400">{t('status.paid')}</dt>
                <dd className="text-white">
                  {order.paid_at ? new Date(order.paid_at).toLocaleString() : '—'}
                </dd>
              </div>
              <div className="flex justify-between border-t border-ink-700 pt-2">
                <dt className="text-ink-400">{t('common.commission')} ({commissionRate}%)</dt>
                <dd className="text-gold-400">{money(order.commission_usd)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-ink-500">
              Buyers pay no extra commission — the platform fee is deducted from the seller’s
              earnings after verified delivery.
            </p>
          </div>

          {order.buyer_note && (
            <div className="card p-5">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-ink-400">
                Your note
              </h3>
              <p className="mt-2 text-sm text-ink-300">{order.buyer_note}</p>
            </div>
          )}

          {evidenceEntries.length > 0 && (
            <div className="card p-5">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-ink-400">
                <Camera className="h-3.5 w-3.5 text-gold-400" /> Delivery evidence
              </h3>
              <ul className="mt-2 space-y-2.5">
                {evidenceEntries.map(({ item, entry }, index) => {
                  const src = entry.path ? evidenceUrls[entry.path] : entry.url;
                  return (
                    <li key={`${item.id}-${index}`} className="text-xs text-ink-300">
                      <p>
                        {entry.label ?? 'Evidence'}
                        {entry.at && (
                          <span className="text-ink-500">
                            {' '}
                            · {new Date(entry.at).toLocaleString()}
                          </span>
                        )}
                      </p>
                      {src && (
                        <a href={src} target="_blank" rel="noreferrer" className="mt-1.5 inline-block">
                          <img
                            src={src}
                            alt="Delivery proof"
                            className="h-24 w-32 rounded-lg border border-ink-700 object-cover"
                          />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-500">
                Visible only to the buyer, the seller and marketplace admins.
              </p>
            </div>
          )}

          <div className="card p-5">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-ink-400">Safety</h3>
            <p className="mt-2 text-xs leading-relaxed text-ink-500">
              {t('checkout.secureNote')} Keep all communication inside the order chat — see{' '}
              <Link to="/help" className="text-gold-400 underline">
                {t('nav.help')}
              </Link>
              .
            </p>
          </div>
        </aside>
      </div>

      {/* ---------------------------------------------------------- dispute modal */}
      <Modal
        open={disputeOpen}
        onClose={() => setDisputeOpen(false)}
        title={t('orders.openDispute')}
        description="Our administrators will review the order and both sides."
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setDisputeOpen(false)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn-danger"
              disabled={busy}
              onClick={() => {
                void run(
                  () => api.orders.openDispute(order.id, dispute.reason, dispute.description),
                  'Dispute opened',
                ).then(() => setDisputeOpen(false));
              }}
            >
              {t('common.submit')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Reason" required>
            <Select
              value={dispute.reason}
              onChange={(e) => setDispute({ ...dispute, reason: e.target.value })}
            >
              <option>Item not received</option>
              <option>Not as described</option>
              <option>Account stopped working</option>
              <option>Seller stopped responding</option>
              <option>Other</option>
            </Select>
          </Field>
          <Field label="Description">
            <Textarea
              rows={4}
              value={dispute.description}
              onChange={(e) => setDispute({ ...dispute, description: e.target.value })}
              placeholder="Explain what happened…"
            />
          </Field>
        </div>
      </Modal>

      {/* ----------------------------------------------------------- review modal */}
      <Modal
        open={Boolean(reviewFor)}
        onClose={() => setReviewFor(null)}
        title={t('orders.leaveReview')}
        description={reviewFor?.title_snapshot}
        footer={
          <>
            <button type="button" className="btn-ghost" onClick={() => setReviewFor(null)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy || !review.comment.trim()}
              onClick={() => {
                if (!reviewFor || !user) return;
                void run(
                  () =>
                    api.reviews.add({
                      product_id: reviewFor.product_id ?? '',
                      seller_id: reviewFor.seller_id,
                      order_id: order.id,
                      buyer_id: user.id,
                      rating: review.rating,
                      comment: review.comment.trim(),
                    }),
                  t('common.success'),
                ).then(() => {
                  setReviewFor(null);
                  setReview({ rating: 5, comment: '' });
                });
              }}
            >
              {t('common.submit')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setReview({ ...review, rating: star })}
                aria-label={`${star} stars`}
                className="p-0.5"
              >
                <Star
                  className={`h-7 w-7 ${
                    star <= review.rating
                      ? 'fill-gold-400 text-gold-400'
                      : 'fill-ink-700 text-ink-700'
                  }`}
                />
              </button>
            ))}
          </div>
          <Textarea
            rows={4}
            value={review.comment}
            onChange={(e) => setReview({ ...review, comment: e.target.value })}
            placeholder="How was your trade?"
          />
        </div>
      </Modal>

      <DeliveryModal
        open={showDelivery}
        onClose={() => setShowDelivery(false)}
        orderId={order.id}
      />
    </div>
  );
}
