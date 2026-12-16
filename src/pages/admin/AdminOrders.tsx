import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Receipt } from 'lucide-react';
import { api } from '../../lib/api';
import { useSettings } from '../../context/SettingsContext';
import { useI18n } from '../../lib/i18n';
import { StatusPill, Badge } from '../../components/ui/Badge';
import { EmptyState, LoadingBlock } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import type { Order } from '../../types';

const GROUPS: Record<string, Order['status'][]> = {
  all: [],
  open: ['pending_payment', 'payment_processing', 'paid', 'in_delivery', 'delivered', 'disputed'],
  completed: ['completed'],
  closed: ['cancelled', 'refunded'],
};

export default function AdminOrders() {
  const { t } = useI18n();
  const { money } = useSettings();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('all');
  const [detail, setDetail] = useState<Order | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.orders
      .all()
      .then((list) => {
        if (!cancelled) setOrders(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const allowed = GROUPS[group] ?? [];
    return orders.filter((order) => {
      if (allowed.length && !allowed.includes(order.status)) return false;
      if (!needle) return true;
      return (
        order.reference.toLowerCase().includes(needle) ||
        (order.buyer?.display_name ?? '').toLowerCase().includes(needle) ||
        (order.buyer?.username ?? '').toLowerCase().includes(needle)
      );
    });
  }, [orders, q, group]);

  const totals = useMemo(() => {
    const gross = orders.reduce((sum, o) => sum + o.total_usd, 0);
    const commission = orders.reduce((sum, o) => sum + o.commission_usd, 0);
    return { gross, commission };
  }, [orders]);

  if (loading) return <LoadingBlock />;

  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-bold text-white sm:text-2xl">{t('admin.orders')}</h1>
        <p className="mt-1 text-sm text-ink-400">
          {orders.length} order(s) · {money(totals.gross)} gross · {money(totals.commission)}{' '}
          commission
        </p>
      </div>

      <div className="mb-4 flex flex-wrap gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search reference or buyer…"
            className="input pl-10"
            aria-label="Search orders"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Object.keys(GROUPS).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setGroup(option)}
              className={`chip ${group === option ? 'chip-active' : ''}`}
            >
              {option === 'all' ? t('common.all') : option}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<Receipt className="h-6 w-6" />}
          title={t('common.noResults')}
          subtitle={t('common.tryAgain')}
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table-app min-w-[860px]">
            <thead>
              <tr>
                <th>{t('orders.reference')}</th>
                <th>Buyer</th>
                <th>Items</th>
                <th>{t('common.total')}</th>
                <th>Commission</th>
                <th>Provider</th>
                <th>{t('common.status')}</th>
                <th>{t('common.date')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((order) => (
                <tr key={order.id}>
                  <td className="font-mono text-sm">{order.reference}</td>
                  <td className="text-ink-300">
                    {order.buyer?.display_name ?? '—'}
                    <span className="block text-xs text-ink-500">
                      @{order.buyer?.username ?? '—'}
                    </span>
                  </td>
                  <td className="text-ink-300">
                    {(order.order_items ?? []).length}
                    {order.dispute_open && (
                      <Badge tone="danger" className="ml-2">
                        {t('status.disputed')}
                      </Badge>
                    )}
                  </td>
                  <td className="font-semibold text-white">{money(order.total_usd)}</td>
                  <td className="text-gold-400">{money(order.commission_usd)}</td>
                  <td className="capitalize text-ink-300">{order.payment_provider ?? '—'}</td>
                  <td>
                    <StatusPill status={order.status} />
                  </td>
                  <td className="text-ink-400">
                    {new Date(order.created_at).toLocaleDateString()}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn-ghost text-xs"
                      onClick={() => setDetail(order)}
                    >
                      {t('common.view')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.reference}
        description={detail ? `${money(detail.total_usd)} · ${detail.status.replace(/_/g, ' ')}` : ''}
        size="lg"
        footer={
          detail ? (
            <>
              <button type="button" className="btn-ghost" onClick={() => setDetail(null)}>
                {t('common.close')}
              </button>
              <Link
                to="/admin/disputes"
                className="btn-secondary"
                onClick={() => setDetail(null)}
              >
                {t('admin.refunds')}
              </Link>
            </>
          ) : null
        }
      >
        {detail && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-2.5">
              <div className="flex justify-between rounded-lg bg-ink-900 px-3 py-2">
                <dt className="text-ink-400">Buyer</dt>
                <dd className="text-white">{detail.buyer?.display_name ?? '—'}</dd>
              </div>
              <div className="flex justify-between rounded-lg bg-ink-900 px-3 py-2">
                <dt className="text-ink-400">Currency</dt>
                <dd className="text-white">{detail.currency}</dd>
              </div>
              <div className="flex justify-between rounded-lg bg-ink-900 px-3 py-2">
                <dt className="text-ink-400">Subtotal</dt>
                <dd className="text-white">{money(detail.subtotal_usd)}</dd>
              </div>
              <div className="flex justify-between rounded-lg bg-ink-900 px-3 py-2">
                <dt className="text-ink-400">Commission</dt>
                <dd className="text-gold-400">{money(detail.commission_usd)}</dd>
              </div>
              <div className="flex justify-between rounded-lg bg-ink-900 px-3 py-2">
                <dt className="text-ink-400">Payment ref</dt>
                <dd className="max-w-[160px] truncate font-mono text-xs text-ink-200">
                  {detail.payment_reference ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between rounded-lg bg-ink-900 px-3 py-2">
                <dt className="text-ink-400">Paid at</dt>
                <dd className="text-white">
                  {detail.paid_at ? new Date(detail.paid_at).toLocaleString() : '—'}
                </dd>
              </div>
            </dl>

            {detail.buyer_note && (
              <div className="rounded-lg border border-ink-700 bg-ink-900 p-3">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-400">Buyer note</p>
                <p className="mt-1 text-ink-200">{detail.buyer_note}</p>
              </div>
            )}

            <ul className="divide-y divide-ink-700/70 rounded-lg border border-ink-700">
              {(detail.order_items ?? []).map((item) => (
                <li key={item.id} className="flex items-center gap-3 p-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-white">
                      {item.title_snapshot}
                    </span>
                    <span className="block text-xs text-ink-500">
                      seller @{item.seller?.username ?? '—'} · qty {item.quantity} · earnings{' '}
                      {money(item.seller_earnings_usd)}
                    </span>
                  </span>
                  <span className="text-ink-300">{money(item.price_usd * item.quantity)}</span>
                  <StatusPill status={item.delivery_status} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </Modal>
    </div>
  );
}
